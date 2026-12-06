'use client'

import { CalendarDays, Inbox, Pencil, Plus } from 'lucide-react'
import type { Tag, TodoList, ViewId } from '@/types/todo'

interface Counts {
  today: number
  inbox: number
  byList: Record<string, number>
}

// Smart views + one pill per project, with open-task counts, and the entry
// points for creating and editing projects.
export default function ViewTabs({
  view,
  lists,
  counts,
  onSelect,
  onNewProject,
  onEditProject,
}: {
  view: ViewId
  lists: TodoList[]
  counts: Counts
  onSelect: (view: ViewId) => void
  onNewProject: () => void
  onEditProject: (list: TodoList) => void
}) {
  const active = lists.find(l => l.id === view)
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1" role="tablist" aria-label="Views">
      <Pill active={view === 'today'} onClick={() => onSelect('today')} icon={<CalendarDays size={13} />} label="TODAY" count={counts.today} />
      <Pill active={view === 'inbox'} onClick={() => onSelect('inbox')} icon={<Inbox size={13} />} label="INBOX" count={counts.inbox} />
      {lists.map(l => (
        <Pill
          key={l.id}
          active={view === l.id}
          onClick={() => onSelect(l.id)}
          label={`${l.emoji} ${l.name.toUpperCase()}`}
          count={counts.byList[l.id] ?? 0}
        />
      ))}
      {active && (
        <IconButton label={`Edit project ${active.name}`} onClick={() => onEditProject(active)}>
          <Pencil size={12} />
        </IconButton>
      )}
      <IconButton label="New project" onClick={onNewProject}>
        <Plus size={14} />
      </IconButton>
    </div>
  )
}

function Pill({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean
  onClick: () => void
  icon?: React.ReactNode
  label: string
  count: number
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className="flex items-center gap-2 rounded-lg px-3 py-[6px] font-mono text-[10px] tracking-[1.5px] transition-colors"
      style={{
        background: active ? 'var(--iven-accent)' : 'transparent',
        color: active ? 'var(--iven-on-accent)' : 'var(--iven-muted)',
        border: 'none',
        cursor: 'pointer',
      }}
    >
      {icon}
      {label}
      {count > 0 && <span style={{ opacity: 0.75 }}>{count}</span>}
    </button>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex items-center justify-center rounded-lg"
      style={{
        width: 26,
        height: 26,
        background: 'transparent',
        color: 'var(--iven-muted)',
        border: '1px dashed var(--iven-grid)',
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  )
}

export function TagFilter({
  tags,
  selected,
  onSelect,
}: {
  tags: Tag[]
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  if (tags.length === 0) return null
  return (
    <div className="mb-6 flex flex-wrap gap-2">
      {tags.map(t => {
        const on = selected === t.id
        return (
          <button
            key={t.id}
            onClick={() => onSelect(on ? null : t.id)}
            aria-pressed={on}
            className="rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors"
            style={{
              background: on ? t.color : 'transparent',
              color: on ? 'var(--iven-on-accent)' : 'var(--iven-muted)',
              border: `1px solid ${on ? t.color : 'var(--iven-border)'}`,
            }}
          >
            #{t.name}
          </button>
        )
      })}
    </div>
  )
}
