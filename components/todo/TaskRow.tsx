'use client'

import { memo } from 'react'
import { Check, GripVertical, Pin, Repeat, Sparkles, Trash2 } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { formatDue, isOverdue } from '@/lib/todo/dates'
import type { Tag, Todo } from '@/types/todo'

// Row actions are always visible on touch screens, where there is no hover to
// reveal them, and revealed on hover or keyboard focus elsewhere.
const REVEAL =
  'transition-opacity focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100'

export interface TaskRowProps {
  task: Todo
  tags: Tag[]
  tagIds: string[] | undefined
  kidsTotal: number
  kidsDone: number
  sortable?: boolean
  onToggle: (id: string) => void
  onEdit: (id: string) => void
  onPin: (id: string) => void
  onRemove: (id: string) => void
  onAcceptTriage: (id: string) => void
  onDismissTriage: (id: string) => void
}

function metaFor(task: Todo): string {
  if (task.due_at) return formatDue(task.due_at)
  if (task.completed && task.completed_at) return `Done ${formatDue(task.completed_at)}`
  return ''
}

// Priority deepens the gold accent rather than introducing a loud red.
function priorityColor(p: number): string | null {
  if (p === 1) return 'var(--iven-accent)'
  if (p === 2) return 'color-mix(in srgb, var(--iven-accent) 60%, transparent)'
  if (p === 3) return 'color-mix(in srgb, var(--iven-accent) 32%, transparent)'
  return null
}

function TaskRowInner(props: TaskRowProps & { dragHandle?: React.ReactNode }) {
  const { task, tags, tagIds, kidsTotal, kidsDone, dragHandle } = props
  const done = task.completed
  const pColor = priorityColor(task.priority)
  const rowTags = tagIds?.length ? tags.filter(t => tagIds.includes(t.id)) : []
  const overdue = !done && !!task.due_at && isOverdue(task.due_at)
  const meta = metaFor(task)

  return (
    <div style={{ borderBottom: '1px solid var(--iven-grid)' }}>
      <div className="group flex items-center gap-2 px-4 py-4 sm:gap-3 sm:px-6">
        {dragHandle}
        {pColor && !done && (
          <span
            className="flex-shrink-0 rounded-full"
            style={{ width: 4, height: 22, background: pColor }}
            title={`Priority ${task.priority}`}
          />
        )}
        <button
          onClick={() => props.onToggle(task.id)}
          role="checkbox"
          aria-checked={done}
          aria-label={`${done ? 'Reopen' : 'Complete'} ${task.title}`}
          className="flex flex-shrink-0 items-center justify-center rounded-[6px]"
          style={{
            width: 22,
            height: 22,
            border: `1px solid ${done ? 'var(--iven-accent)' : 'var(--iven-grid)'}`,
            background: done ? 'var(--iven-accent)' : 'transparent',
            cursor: 'pointer',
          }}
        >
          {done && <Check size={13} strokeWidth={3.2} style={{ color: 'var(--iven-on-accent)' }} />}
        </button>

        <button
          onClick={() => props.onEdit(task.id)}
          className="min-w-0 flex-1 text-left"
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          aria-label={`Edit ${task.title}`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className="truncate text-[15px]"
              style={{
                color: done ? 'var(--iven-muted)' : overdue ? 'var(--iven-warn)' : 'var(--iven-text)',
                textDecoration: done ? 'line-through' : 'none',
              }}
            >
              {task.title}
            </span>
            {task.recurrence_id && (
              <Repeat size={12} aria-label="Repeats" style={{ color: 'var(--iven-muted)', flexShrink: 0 }} />
            )}
            {kidsTotal > 0 && (
              <span
                className="flex-shrink-0 rounded-full px-1.5 font-mono text-[10px]"
                style={{ background: 'var(--iven-grid)', color: 'var(--iven-text)' }}
              >
                {kidsDone}/{kidsTotal}
              </span>
            )}
          </span>
          {meta && (
            <span
              className="mt-0.5 block font-mono text-[11px] sm:hidden"
              style={{ color: overdue ? 'var(--iven-warn)' : 'var(--iven-muted)' }}
            >
              {meta}
            </span>
          )}
          {rowTags.length > 0 && (
            <span className="mt-1 flex flex-wrap gap-1">
              {rowTags.map(t => (
                <span
                  key={t.id}
                  className="rounded-full px-1.5 font-mono text-[9px]"
                  style={{ color: 'var(--iven-muted)', border: `1px solid ${t.color}` }}
                >
                  #{t.name}
                </span>
              ))}
            </span>
          )}
        </button>

        {meta && (
          <span
            className="hidden flex-shrink-0 font-mono text-[12px] sm:inline"
            style={{ color: overdue ? 'var(--iven-warn)' : 'var(--iven-muted)' }}
          >
            {meta}
          </span>
        )}

        {!done && (
          <button
            onClick={() => props.onPin(task.id)}
            className={`flex-shrink-0 ${task.pinned ? '' : REVEAL}`}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: task.pinned ? 'var(--iven-accent)' : 'var(--iven-muted)',
              padding: 2,
            }}
            aria-label={task.pinned ? `Unpin ${task.title}` : `Pin ${task.title} to Focus`}
            aria-pressed={task.pinned}
          >
            <Pin size={14} fill={task.pinned ? 'currentColor' : 'none'} />
          </button>
        )}
        <button
          onClick={() => props.onRemove(task.id)}
          className={`flex-shrink-0 ${REVEAL}`}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--iven-muted)', padding: 2 }}
          aria-label={`Delete ${task.title}`}
        >
          <Trash2 size={14} />
        </button>
      </div>

      {task.triage_suggestion && !done && (
        <div className="-mt-1 flex items-center gap-2 px-4 pb-3 sm:px-6">
          <Sparkles size={12} style={{ color: 'var(--iven-accent)' }} />
          <span className="font-mono text-[10px] tracking-[0.5px]" style={{ color: 'var(--iven-muted)' }}>
            SUGGESTED
          </span>
          <button
            onClick={() => props.onAcceptTriage(task.id)}
            className="rounded-full px-2 py-0.5 font-mono text-[10px]"
            style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}
          >
            ACCEPT
          </button>
          <button
            onClick={() => props.onDismissTriage(task.id)}
            className="rounded-full px-2 py-0.5 font-mono text-[10px]"
            style={{ background: 'transparent', color: 'var(--iven-muted)', border: '1px solid var(--iven-border)' }}
          >
            DISMISS
          </button>
        </div>
      )}
    </div>
  )
}

function SortableRow(props: TaskRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.task.id,
  })
  const handle = (
    <button
      {...attributes}
      {...listeners}
      className={`flex-shrink-0 cursor-grab touch-none ${REVEAL}`}
      style={{ background: 'none', border: 'none', color: 'var(--iven-muted)', padding: 0 }}
      aria-label={`Reorder ${props.task.title}`}
    >
      <GripVertical size={14} />
    </button>
  )
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
    >
      <TaskRowInner {...props} dragHandle={handle} />
    </div>
  )
}

// Memoized: with stable handlers from the store, a row re-renders only when its
// own task, tags or subtask counts change.
const TaskRow = memo(function TaskRow(props: TaskRowProps) {
  return props.sortable ? <SortableRow {...props} /> : <TaskRowInner {...props} />
})

export default TaskRow
