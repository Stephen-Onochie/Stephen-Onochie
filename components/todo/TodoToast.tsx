'use client'

import type { TodoNotice } from '@/lib/todo/store'

// Failed writes, and the way back from completing, moving or deleting.
export default function TodoToast({ notice, onDismiss }: { notice: TodoNotice | null; onDismiss: () => void }) {
  if (!notice) return null
  return (
    <div
      key={notice.id}
      role={notice.kind === 'error' ? 'alert' : 'status'}
      className="fixed bottom-[calc(1.25rem+var(--iven-dock))] left-1/2 z-[55] flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-xl py-1.5 pl-4 pr-1.5 font-ui text-[15px]"
      style={{ background: 'var(--iven-text)', color: 'var(--iven-bg)', boxShadow: '0 12px 32px rgba(0,0,0,0.28)' }}
    >
      <span className="min-w-0 truncate">{notice.message}</span>
      <button
        onClick={notice.onAction ?? onDismiss}
        className="min-h-10 flex-shrink-0 rounded-lg px-3 font-semibold underline underline-offset-4"
      >
        {notice.actionLabel ?? 'OK'}
      </button>
    </div>
  )
}
