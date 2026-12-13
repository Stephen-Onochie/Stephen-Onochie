'use client'

export default function EmptyState({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return (
    <div className="rounded-2xl p-8 text-center flex flex-col items-center gap-3" style={{ background: 'var(--iven-surface)', border: '1px dashed var(--iven-grid)' }}>
      <div className="font-playfair text-[20px] font-bold" style={{ color: 'var(--iven-text)' }}>{title}</div>
      <p className="text-[13px] max-w-[440px] m-0" style={{ color: 'var(--iven-muted)' }}>{body}</p>
      {action && onAction && (
        <button
          onClick={onAction}
          className="font-mono text-[11px] font-semibold uppercase tracking-[1.5px] px-4 py-2 rounded-lg mt-1"
          style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}
        >
          {action}
        </button>
      )}
    </div>
  )
}
