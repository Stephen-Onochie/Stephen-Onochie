'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Camera } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { todayEastern } from '@/lib/dates'
import { deleteHairPhoto, fetchHairPhotos, saveHairPhoto } from '@/lib/hair/supabase'
import { ANGLES, angleLabel, anglesToShoot, firstAndLatest, formatDay, groupWeeks, nextSunday, weekNumber, weekOf } from '@/lib/hair/weeks'
import type { HairAngle, HairPhotoView } from '@/types/hair'
import CameraFlow from './CameraFlow'
import PhotoViewer from './PhotoViewer'

function Photo({ photo, caption, onOpen }: { photo: HairPhotoView; caption: string; onOpen: (p: HairPhotoView) => void }) {
  return (
    <button onClick={() => onOpen(photo)} className="block w-full text-left">
      <span className="block aspect-[3/4] overflow-hidden rounded-xl" style={{ background: 'var(--iven-surface)' }}>
        {photo.url && (
           
          <img src={photo.url} alt={`${angleLabel(photo.angle)}, ${formatDay(photo.taken_on)}`} loading="lazy" className="h-full w-full object-cover" />
        )}
      </span>
      <span className="mt-1.5 block text-[14px]" style={{ color: 'var(--iven-soft)' }}>{caption}</span>
    </button>
  )
}

export default function HairTracker() {
  const supabase = useMemo(() => createClient(), [])
  const [photos, setPhotos] = useState<HairPhotoView[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [shooting, setShooting] = useState<HairAngle[] | null>(null)
  const [viewing, setViewing] = useState<HairPhotoView | null>(null)
  const [angle, setAngle] = useState<HairAngle>('left')

  const load = useCallback(async () => {
    try {
      setPhotos(await fetchHairPhotos(supabase))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [supabase])

  useEffect(() => {
    load()
  }, [load])

  if (failed && !photos) {
    return (
      <div>
        <p className="m-0 text-[16px]">Your photos didn&apos;t load.</p>
        <button onClick={load} className="mt-3 h-12 rounded-lg px-5 text-[15px] font-semibold" style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}>Try again</button>
      </div>
    )
  }
  if (!photos) return <div className="h-40 animate-pulse rounded-2xl" style={{ background: 'var(--iven-surface)' }} />

  const today = todayEastern()
  const weeks = groupWeeks(photos)
  const taken = weeks.find(w => w.week === weekOf(today))
  const left = anglesToShoot(photos, today)
  const done = !!taken && left.length === ANGLES.length
  const number = weeks.length ? weekNumber(weeks[weeks.length - 1].week, today) : 0
  const pair = firstAndLatest(photos, angle)

  const status = !weeks.length
    ? 'Take your starting photos. Every later week is compared to these.'
    : done
      ? `Done for this week. Next photos ${formatDay(nextSunday(today))}.`
      : taken
        ? `${ANGLES.length - left.length} of ${ANGLES.length} angles taken this week.`
        : `Last taken ${formatDay(weeks[0].photos[0].taken_on)}.`

  return (
    <div className="mx-auto w-full max-w-3xl">
      <section>
        <h2 className="m-0 text-[22px] font-bold tabular-nums">Week {number}</h2>
        <p className="m-0 mt-1 text-[16px]" style={{ color: 'var(--iven-soft)' }}>{status}</p>
        <button
          onClick={() => setShooting(left)}
          className="mt-4 flex h-16 w-full items-center justify-center gap-3 rounded-2xl text-[18px] font-bold"
          style={done ? { border: '1px solid var(--iven-border)' } : { background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}
        >
          <Camera size={24} /> {done ? 'Take more photos' : taken ? 'Finish this week' : 'Take photos'}
        </button>
      </section>

      {weeks.length > 0 && (
        <section className="mt-9">
          <h2 className="m-0 text-[20px] font-bold">First vs. latest</h2>
          <div role="group" aria-label="Angle" className="mt-3 grid grid-cols-4 gap-1 rounded-xl p-1" style={{ background: 'var(--iven-surface)' }}>
            {ANGLES.map(a => (
              <button
                key={a.id}
                onClick={() => setAngle(a.id)}
                aria-pressed={angle === a.id}
                aria-label={a.label}
                className="min-h-11 rounded-lg text-[14px] font-semibold"
                style={angle === a.id ? { background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' } : undefined}
              >
                {a.label.split(' ')[0]}
              </button>
            ))}
          </div>
          {pair ? (
            <div className="mt-3 grid grid-cols-2 gap-3">
              {pair.map(p => (
                <Photo key={p.id} photo={p} caption={`Week ${weekNumber(weeks[weeks.length - 1].week, p.taken_on)}, ${formatDay(p.taken_on)}`} onOpen={setViewing} />
              ))}
            </div>
          ) : (
            <p className="m-0 mt-3 text-[15px]" style={{ color: 'var(--iven-soft)' }}>
              This fills in once you have {angleLabel(angle).toLowerCase()} photos from two different weeks.
            </p>
          )}
        </section>
      )}

      {weeks.map(w => (
        <section key={w.week} className="mt-9">
          <h2 className="m-0 text-[20px] font-bold tabular-nums">
            Week {w.number} <span className="text-[14px] font-normal" style={{ color: 'var(--iven-soft)' }}>{formatDay(w.photos[0].taken_on)}</span>
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {w.photos.map(p => <Photo key={p.id} photo={p} caption={angleLabel(p.angle)} onOpen={setViewing} />)}
          </div>
        </section>
      ))}

      {shooting && (
        <CameraFlow
          angles={shooting}
          onSave={async (a, blob) => {
            await saveHairPhoto(supabase, a, blob)
            load()
          }}
          onClose={() => setShooting(null)}
        />
      )}
      {viewing && (
        <PhotoViewer
          photo={viewing}
          onDelete={async p => {
            await deleteHairPhoto(supabase, p)
            setPhotos(list => list?.filter(x => x.id !== p.id) ?? null)
            setViewing(null)
          }}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}
