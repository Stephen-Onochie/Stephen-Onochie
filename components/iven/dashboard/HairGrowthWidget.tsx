'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { todayEastern } from '@/lib/dates'
import { formatDay, nextSunday, weekNumber, weekOf } from '@/lib/hair/weeks'

export default function HairGrowthWidget() {
  const supabase = useMemo(() => createClient(), [])
  const [dates, setDates] = useState<string[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    supabase.from('hair_photos').select('taken_on').order('taken_on').then(({ data, error }) => {
      if (error) setFailed(true)
      else setDates(data.map(d => d.taken_on as string))
    })
  }, [supabase])

  const today = todayEastern()
  const last = dates?.[dates.length - 1]
  const due = !last || weekOf(last) !== weekOf(today)

  return (
    <div className="flex flex-1 flex-col rounded-[18px] p-6" style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)' }}>
      <div className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: 'var(--iven-accent)' }}>Hair growth</div>
      {failed ? (
        <p className="m-0 mt-3 text-[15px]">Couldn&apos;t load your photo dates.</p>
      ) : !dates ? (
        <div className="mt-3 h-12 animate-pulse rounded-lg" style={{ background: 'var(--iven-grid)', opacity: 0.3 }} />
      ) : (
        <>
          <p className="m-0 mt-3 text-[22px] font-bold tabular-nums">Week {last ? weekNumber(dates[0], today) : 0}</p>
          <p className="m-0 mt-1 text-[15px]" style={{ color: 'var(--iven-soft)' }}>
            {last ? `Last photos ${formatDay(last)}. ${due ? 'This week is due.' : `Next ${formatDay(nextSunday(today))}.`}` : 'No photos yet.'}
          </p>
        </>
      )}
      <Link href="/apps/hair" className="mt-auto self-end pt-3 text-[14px] font-semibold">{due ? 'Take photos' : 'View photos'}</Link>
    </div>
  )
}
