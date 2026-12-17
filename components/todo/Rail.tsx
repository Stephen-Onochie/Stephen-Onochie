'use client'

import { CalendarDays, CheckCheck, Inbox, Layers, Pencil, Plus, Sun } from 'lucide-react'
import type { TodoList, ViewId } from '@/types/todo'
import type { viewCounts } from '@/lib/todo/selectors'

type Counts = ReturnType<typeof viewCounts>

export const SMART_VIEWS = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'upcoming', label: 'Upcoming', icon: CalendarDays },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'all', label: 'All tasks', icon: Layers },
  { id: 'done', label: 'Done', icon: CheckCheck },
] as const

function countFor(id: string, counts: Counts): number {
  if (id === 'today' || id === 'upcoming' || id === 'inbox' || id === 'all') return counts[id]
  return counts.byList[id] ?? 0
}

interface Props {
  view: ViewId
  lists: TodoList[]
  counts: Counts
  onSelect: (view: ViewId) => void
  onNewProject: () => void
  onEditProject: (list: TodoList) => void
}

// Wide screens: a column of views.
export function Rail({ view, lists, counts, onSelect, onNewProject, onEditProject }: Props) {
  return (
    <nav aria-label="Views" className="flex flex-col">
      {SMART_VIEWS.map(v => (
        <Item key={v.id} on={view === v.id} onClick={() => onSelect(v.id)} count={v.id === 'done' ? 0 : countFor(v.id, counts)}>
          <v.icon size={18} strokeWidth={1.7} aria-hidden /> {v.label}
        </Item>
      ))}
      <div className="mb-1 mt-6 flex items-center justify-between pl-3 text-[13px] font-medium" style={{ color: 'var(--iven-soft)' }}>
        Projects
        <button onClick={onNewProject} aria-label="New project" className="td-focus flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--iven-hair)]">
          <Plus size={16} />
        </button>
      </div>
      {lists.map(l => (
        <div key={l.id} className="group relative">
          <Item on={view === l.id} onClick={() => onSelect(l.id)} count={countFor(l.id, counts)}>
            <span className="flex w-[18px] justify-center" aria-hidden>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
            </span>
            <span className="min-w-0 truncate">{l.name}</span>
          </Item>
          <button
            onClick={() => onEditProject(l)}
            aria-label={`Edit ${l.name}`}
            className="td-focus absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-lg opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
            style={{ background: 'var(--iven-bg)', color: 'var(--iven-soft)' }}
          >
            <Pencil size={14} />
          </button>
        </div>
      ))}
    </nav>
  )
}

function Item({ on, onClick, count, children }: { on: boolean; onClick: () => void; count: number; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className="td-focus flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] transition-colors"
      style={{
        background: on ? 'var(--iven-hair)' : undefined,
        color: 'var(--iven-text)',
        fontWeight: on ? 600 : 400,
      }}
    >
      <span className="flex min-w-0 flex-1 items-center gap-3">{children}</span>
      {count > 0 && (
        <span className="text-[13px] font-normal tabular-nums" style={{ color: 'var(--iven-soft)' }}>{count}</span>
      )}
    </button>
  )
}

// Phones and upright tablets: the same views in one scrolling row.
export function ViewStrip({ view, lists, counts, onSelect, onNewProject }: Omit<Props, 'onEditProject'>) {
  const views = [
    ...SMART_VIEWS.map(v => ({ id: v.id as string, label: v.label as string, color: null as string | null })),
    ...lists.map(l => ({ id: l.id, label: l.name, color: l.color })),
  ]
  return (
    <nav aria-label="Views" className="iven-no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 sm:-mx-8 sm:px-8">
      {views.map(v => {
        const on = view === v.id
        const count = v.id === 'done' ? 0 : countFor(v.id, counts)
        return (
          <button
            key={v.id}
            ref={el => {
              if (on) el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
            }}
            onClick={() => onSelect(v.id)}
            aria-current={on ? 'page' : undefined}
            className="td-focus flex h-11 flex-shrink-0 items-center gap-2 rounded-lg px-3 text-[15px]"
            style={{
              background: on ? 'var(--iven-text)' : undefined,
              color: on ? 'var(--iven-bg)' : 'var(--iven-text)',
              fontWeight: on ? 600 : 400,
            }}
          >
            {v.color && <span className="h-2 w-2 rounded-full" style={{ background: v.color }} aria-hidden />}
            {v.label}
            {count > 0 && <span className="text-[13px] font-normal tabular-nums opacity-70">{count}</span>}
          </button>
        )
      })}
      <button onClick={onNewProject} aria-label="New project" className="td-focus flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg">
        <Plus size={18} />
      </button>
    </nav>
  )
}
