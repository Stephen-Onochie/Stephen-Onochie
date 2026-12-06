'use client'

import { X } from 'lucide-react'
import type { TodoNotice } from '@/lib/todo/store'

// Bottom-of-screen notice for failed writes and the undo window after a delete.
export default function TodoToast({ notice, onDismiss }: { notice: TodoNotice | null; onDismiss: () => void }) {
  if (!notice) return null
  return (
    <div
      role={notice.kind === 'error' ? 'alert' : 'status'}
      className="fixed bottom-6 left-1/2 z-[60] flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-xl px-4 py-3"
      style={{
        background: 'var(--iven-surface)',
        border: `1px solid ${notice.kind === 'error' ? 'var(--iven-warn)' : 'var(--iven-border)'}`,
        boxShadow: '0 12px 32px rgba(0,0,0,0.25)',
      }}
    >
      <span
        className="truncate font-inter text-[13px]"
        style={{ color: notice.kind === 'error' ? 'var(--iven-warn)' : 'var(--iven-text)' }}
      >
        {notice.message}
      </span>
      {notice.actionLabel && notice.onAction && (
        <button
          onClick={notice.onAction}
          className="flex-shrink-0 rounded-lg px-3 py-1 font-mono text-[10px] font-semibold tracking-[1.5px]"
          style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}
        >
          {notice.actionLabel}
        </button>
      )}
      <button onClick={onDismiss} aria-label="Dismiss" className="flex-shrink-0" style={{ color: 'var(--iven-muted)' }}>
        <X size={14} />
      </button>
    </div>
  )
}
