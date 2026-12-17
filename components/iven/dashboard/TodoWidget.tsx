'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { Check } from 'lucide-react'
import Composer from '@/components/todo/Composer'
import { formatDue, isOverdue } from '@/lib/todo/dates'
import { outstanding, viewCounts } from '@/lib/todo/selectors'
import { useTodos } from '@/lib/todo/store'

const SHOWN = 6

export default function TodoWidget() {
  const { todos, lists, loading, actions } = useTodos()
  const open = useMemo(() => outstanding(todos), [todos])
  const { today } = useMemo(() => viewCounts(todos), [todos])

  return (
    <div
      className="flex h-full flex-col overflow-y-auto rounded-[18px] p-6 font-ui"
      style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)', color: 'var(--iven-text)' }}
    >
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold">To-do</h2>
        <Link href="/apps/todo" className="text-[14px] underline underline-offset-4" style={{ color: 'var(--iven-soft)' }}>
          {today ? `${today} for today` : 'Open'}
        </Link>
      </div>
      <Composer lists={lists} view="today" onAdd={actions.addTask} />
      {!loading && open.length === 0 && (
        <p className="pt-4 text-[15px]" style={{ color: 'var(--iven-soft)' }}>All caught up.</p>
      )}
      <ul className="m-0 mt-2 list-none p-0">
        {open.slice(0, SHOWN).map(t => (
          <li key={t.id} className="flex items-start" style={{ borderBottom: '1px solid var(--iven-hair)' }}>
            <button
              onClick={() => void actions.toggle(t.id)}
              aria-label={`Complete ${t.title}`}
              className="td-focus group flex h-11 w-9 flex-shrink-0 items-center rounded-lg"
            >
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full"
                style={{ border: '1.5px solid color-mix(in srgb, var(--iven-soft) 70%, transparent)' }}
              >
                <Check size={12} strokeWidth={3} className="opacity-0 group-hover:opacity-60" />
              </span>
            </button>
            <Link href={`/apps/todo?task=${t.id}`} className="td-focus flex min-w-0 flex-1 items-baseline gap-3 rounded-lg py-2.5">
              <span className="min-w-0 flex-1 text-[15px] leading-6 [overflow-wrap:anywhere]">{t.title}</span>
              {t.due_at && (
                <span
                  className="flex-shrink-0 text-[13px]"
                  style={isOverdue(t.due_at) ? { color: 'var(--iven-late)', fontWeight: 600 } : { color: 'var(--iven-soft)' }}
                >
                  {formatDue(t.due_at)}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
