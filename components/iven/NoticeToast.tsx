'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { X } from 'lucide-react'
import { dismissNotice, getNotice, subscribeNotices } from '@/lib/notices'

// Top of the screen on phones: the capture sheet and keyboard own the bottom.
export default function NoticeToast() {
  const notice = useSyncExternalStore(subscribeNotices, getNotice, () => null)
  if (!notice) return null
  const error = notice.kind === 'error'
  return (
    <div
      role={error ? 'alert' : 'status'}
      className="fixed left-1/2 top-[calc(0.75rem+env(safe-area-inset-top,0px))] sm:bottom-5 sm:top-auto z-[95] flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-xl py-2 pl-4 pr-2 font-ui text-[14px]"
      style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)', boxShadow: '0 12px 32px rgba(0,0,0,0.28)' }}
    >
      <span className="min-w-0">{notice.message}</span>
      {notice.href && (
        <Link href={notice.href} onClick={dismissNotice} className="flex-shrink-0 px-2 py-2 font-semibold underline underline-offset-4">
          {notice.hrefLabel ?? 'Open'}
        </Link>
      )}
      <button onClick={dismissNotice} aria-label="Dismiss" className="flex h-9 w-9 flex-shrink-0 items-center justify-center">
        <X size={16} />
      </button>
    </div>
  )
}
