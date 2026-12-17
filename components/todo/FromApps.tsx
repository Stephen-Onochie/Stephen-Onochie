'use client'

import Link from 'next/link'
import { Plus } from 'lucide-react'
import { NAV_APPS } from '@/components/iven/nav-registry'
import type { AgendaItem } from '@/lib/agenda/build'

// What the other mini apps need today. Each row opens the app that owns it;
// finishing the work there takes it off this list.
export default function FromApps({
  items,
  limit,
  onAdd,
}: {
  items: AgendaItem[]
  limit?: number
  // Offered where the item can be turned into a task that links back.
  onAdd?: (item: AgendaItem) => void
}) {
  const shown = limit ? items.slice(0, limit) : items
  if (!shown.length) return null
  return (
    <ul className="m-0 list-none p-0">
      {shown.map(item => {
        const app = NAV_APPS.find(a => a.id === item.app)
        const Icon = app?.icon
        return (
          <li key={item.id} className="flex items-start" style={{ borderBottom: '1px solid var(--iven-hair)' }}>
            <Link href={item.href} className="td-focus flex min-w-0 flex-1 items-start gap-1 rounded-lg pr-2 hover:bg-[var(--iven-hair)]">
              <span className="flex h-12 w-11 flex-shrink-0 items-center justify-center" style={{ color: 'var(--iven-soft)' }}>
                {Icon && <Icon size={19} strokeWidth={1.7} aria-hidden />}
              </span>
              <span className="min-w-0 flex-1 py-3">
                <span className="block text-[16px] leading-6 [overflow-wrap:anywhere]" style={{ color: 'var(--iven-text)' }}>{item.title}</span>
                {item.detail && (
                  <span className="block text-[13px] leading-5" style={{ color: 'var(--iven-soft)' }}>{item.detail}</span>
                )}
              </span>
            </Link>
            {onAdd && (
              <button
                onClick={() => onAdd(item)}
                aria-label={`Add “${item.title}” to today's tasks`}
                title="Add to today"
                className="td-focus flex h-12 w-11 flex-shrink-0 items-center justify-center rounded-lg"
                style={{ color: 'var(--iven-soft)' }}
              >
                <Plus size={18} />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
