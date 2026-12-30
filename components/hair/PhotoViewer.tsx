'use client'

import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Trash2, X } from 'lucide-react'
import { angleLabel, formatDay } from '@/lib/hair/weeks'
import type { HairPhotoView } from '@/types/hair'

export default function PhotoViewer({
  photo,
  onDelete,
  onClose,
}: {
  photo: HairPhotoView
  onDelete: (photo: HairPhotoView) => Promise<void>
  onClose: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  const remove = async () => {
    setBusy(true)
    setError(false)
    try {
      await onDelete(photo)
    } catch {
      setError(true)
      setBusy(false)
    }
  }

  return (
    <Dialog.Root open onOpenChange={open => !open && !busy && onClose()}>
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
          <div className="flex items-start justify-between py-2 pl-4 pr-2">
            <div className="pt-1.5">
              <Dialog.Title className="m-0 text-[20px] font-bold">{angleLabel(photo.angle)}</Dialog.Title>
              <Dialog.Description className="m-0 mt-0.5 text-[14px]" style={{ color: 'var(--iven-soft)' }}>{formatDay(photo.taken_on)}</Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close photo" className="flex h-11 w-11 items-center justify-center"><X size={24} /></Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center px-4">
            {photo.url && (
               
              <img src={photo.url} alt={`${angleLabel(photo.angle)}, ${formatDay(photo.taken_on)}`} className="max-h-full max-w-full rounded-xl object-contain" />
            )}
          </div>
          <div className="mx-auto mt-4 flex w-full max-w-md flex-col gap-2 px-4">
            {error && <p role="alert" className="m-0 text-center text-[14px]" style={{ color: 'var(--iven-late)' }}>That didn&apos;t delete. Try again.</p>}
            {confirming ? (
              <div className="flex gap-3">
                <button onClick={() => setConfirming(false)} disabled={busy} className="h-12 flex-1 rounded-lg text-[15px] font-semibold" style={{ border: '1px solid var(--iven-border)' }}>Keep it</button>
                <button onClick={remove} disabled={busy} className="h-12 flex-1 rounded-lg text-[15px] font-semibold" style={{ background: 'var(--iven-late)', color: 'var(--iven-bg)' }}>
                  {busy ? 'Deleting…' : 'Delete for good'}
                </button>
              </div>
            ) : (
              <button onClick={() => setConfirming(true)} className="flex h-12 items-center justify-center gap-2 text-[15px] font-semibold"><Trash2 size={18} /> Delete photo</button>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
