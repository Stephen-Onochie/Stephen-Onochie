'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Camera, SwitchCamera, Timer, X } from 'lucide-react'
import { ANGLES } from '@/lib/hair/weeks'
import { fileToHairJpeg, toHairJpeg } from '@/lib/hair/capture'
import type { HairAngle } from '@/types/hair'

type Facing = 'user' | 'environment'
type Shot = { blob: Blob; url: string }

const TIMER_SECS = 3
const SIDE = 'flex h-12 w-full items-center justify-center gap-2 rounded-lg text-[15px] font-semibold disabled:opacity-50'

export default function CameraFlow({
  angles,
  onSave,
  onClose,
}: {
  angles: HairAngle[]
  onSave: (angle: HairAngle, blob: Blob) => Promise<void>
  onClose: () => void
}) {
  const [step, setStep] = useState(0)
  const angle = ANGLES.find(a => a.id === angles[step])!
  const [facing, setFacing] = useState<Facing>(angle.id === 'crown' ? 'environment' : 'user')
  const [timerOn, setTimerOn] = useState(angle.id === 'crown')
  const [count, setCount] = useState<number | null>(null)
  const [shot, setShot] = useState<Shot | null>(null)
  const [ready, setReady] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    setReady(false)
    setBlocked(false)
    const start = async () => {
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        })
        if (cancelled) return next.getTracks().forEach(t => t.stop())
        stream = next
        if (video.current) video.current.srcObject = next
      } catch {
        if (!cancelled) setBlocked(true)
      }
    }
    start()
    // Phones cut the camera when the app goes to the background.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && stream?.getTracks().some(t => t.readyState === 'ended')) setAttempt(n => n + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [facing, attempt])

  useEffect(() => {
    if (!shot) return
    return () => URL.revokeObjectURL(shot.url)
  }, [shot])

  const keepShot = useCallback((blob: Blob) => {
    setError(null)
    setShot({ blob, url: URL.createObjectURL(blob) })
  }, [])

  const snap = useCallback(async () => {
    const el = video.current
    if (!el?.videoWidth) return
    try {
      keepShot(await toHairJpeg(el, el.videoWidth, el.videoHeight))
    } catch {
      setError("That photo didn't work. Try again.")
    }
  }, [keepShot])

  useEffect(() => {
    if (count === null) return
    const t = setTimeout(() => {
      if (count > 1) return setCount(count - 1)
      setCount(null)
      snap()
    }, 1000)
    return () => clearTimeout(t)
  }, [count, snap])

  const goNext = () => {
    const next = angles[step + 1]
    if (!next) return onClose()
    setShot(null)
    setCount(null)
    setError(null)
    setStep(step + 1)
    if (next === 'crown') {
      setFacing('environment')
      setTimerOn(true)
    }
  }

  const keep = async () => {
    if (!shot) return
    setSaving(true)
    setError(null)
    try {
      await onSave(angle.id, shot.blob)
      goNext()
    } catch {
      setError("That didn't save. Check your connection and tap Keep again.")
    } finally {
      setSaving(false)
    }
  }

  const pickFile = async (file: File | undefined) => {
    if (!file) return
    try {
      keepShot(await fileToHairJpeg(file))
    } catch {
      setError("That photo couldn't be read. Try taking it again.")
    }
  }

  return (
    <Dialog.Root open onOpenChange={open => !open && !saving && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          data-iven-theme="dark"
          className="fixed inset-0 z-[80] flex h-[100dvh] flex-col"
          style={{
            background: 'var(--iven-bg)',
            color: 'var(--iven-text)',
            paddingTop: 'env(safe-area-inset-top, 0px)',
            paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div className="flex items-start justify-between gap-2 py-2 pl-4 pr-2">
            <div className="pt-1.5">
              <Dialog.Title className="m-0 text-[20px] font-bold">{angle.label}</Dialog.Title>
              <Dialog.Description className="m-0 mt-0.5 text-[14px]" style={{ color: 'var(--iven-soft)' }}>
                <span className="tabular-nums">{step + 1} of {angles.length}.</span> {angle.tip}
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close camera" disabled={saving} className="flex h-11 w-11 shrink-0 items-center justify-center">
              <X size={24} />
            </Dialog.Close>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center px-4 [container-type:size]">
            <div className="relative aspect-[3/4] overflow-hidden rounded-xl" style={{ width: 'min(100cqw, 75cqh)', background: 'var(--iven-surface)' }}>
              <video
                ref={video}
                autoPlay
                playsInline
                muted
                onLoadedData={() => setReady(true)}
                className={`h-full w-full object-cover ${blocked ? 'hidden' : ''}`}
                style={facing === 'user' ? { transform: 'scaleX(-1)' } : undefined}
              />
              {blocked && !shot && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                  <p className="m-0 text-[15px]">The live camera is blocked or unavailable. You can use your phone&apos;s camera instead.</p>
                  <button onClick={() => fileInput.current?.click()} className={SIDE} style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}>
                    <Camera size={18} /> Open phone camera
                  </button>
                  <button onClick={() => setAttempt(n => n + 1)} className="min-h-11 text-[14px] underline">Try the live camera again</button>
                </div>
              )}
              {shot && (
                 
                <img src={shot.url} alt={`${angle.label}, just taken`} className="absolute inset-0 h-full w-full object-cover" />
              )}
              {count !== null && (
                <div aria-live="assertive" className="absolute inset-0 flex items-center justify-center bg-black/25 text-[120px] font-bold tabular-nums text-white">
                  {count}
                </div>
              )}
            </div>
          </div>

          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            capture={facing}
            hidden
            onChange={e => {
              pickFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />

          <p role="alert" className="m-0 min-h-7 px-4 pt-2 text-center text-[14px]" style={{ color: 'var(--iven-late)' }}>{error}</p>

          {shot ? (
            <div className="mx-auto flex h-[108px] w-full max-w-md items-center gap-3 px-4">
              <button onClick={() => setShot(null)} disabled={saving} className={SIDE} style={{ border: '1px solid var(--iven-border)' }}>Retake</button>
              <button onClick={keep} disabled={saving} className={SIDE} style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}>
                {saving ? 'Saving…' : 'Keep'}
              </button>
            </div>
          ) : (
            <div className="mx-auto grid h-[108px] w-full max-w-md grid-cols-[1fr_auto_1fr] items-center px-4">
              <div className="flex gap-1">
                <button
                  onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}
                  disabled={blocked || count !== null}
                  aria-label="Flip camera"
                  className="flex h-12 w-12 items-center justify-center rounded-full disabled:opacity-40"
                >
                  <SwitchCamera size={24} />
                </button>
                <button
                  onClick={() => setTimerOn(!timerOn)}
                  disabled={blocked || count !== null}
                  aria-label="3-second timer"
                  aria-pressed={timerOn}
                  className="flex h-12 items-center justify-center gap-1 rounded-full px-3 text-[14px] font-semibold tabular-nums disabled:opacity-40"
                  style={timerOn ? { background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' } : undefined}
                >
                  <Timer size={20} /> 3s
                </button>
              </div>
              <button
                onClick={() => (count !== null ? setCount(null) : timerOn ? setCount(TIMER_SECS) : snap())}
                disabled={!ready || blocked}
                aria-label={count !== null ? 'Cancel timer' : 'Take photo'}
                className="flex h-[76px] w-[76px] items-center justify-center rounded-full border-4 disabled:opacity-40"
                style={{ borderColor: 'var(--iven-text)' }}
              >
                <span className="h-[58px] w-[58px] rounded-full" style={{ background: 'var(--iven-accent)' }} />
              </button>
              <button onClick={goNext} className="h-12 justify-self-end px-3 text-[15px] font-semibold">Skip</button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
