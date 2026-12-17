'use client'

import Link from 'next/link'
import { memo, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, CalendarDays, Check, Flag, ListChecks, Repeat, StickyNote } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { navItemFor, navName } from '@/components/iven/nav-registry'
import WhenMenu from './WhenMenu'
import { formatDue, isOverdue, timeLabel } from '@/lib/todo/dates'
import type { Tag, Todo, TodoList } from '@/types/todo'

// Long enough to see the tick and the strike-through before the row leaves.
const SETTLE_MS = 320
const SWIPE_PX = 76

export interface RowHandlers {
  onToggle: (id: string) => void
  onOpen: (id: string) => void
  onMove: (id: string, due: string | null, label: string) => void
  onAcceptTriage: (id: string) => void
  onDismissTriage: (id: string) => void
}

export interface TaskRowProps extends RowHandlers {
  task: Todo
  list: TodoList | undefined
  tags: Tag[]
  kidsTotal: number
  kidsDone: number
  selected: boolean
  suggestedProject?: string
  // Say the day unless the section heading already does.
  showDay: boolean
  // Moves the row within its section, for keyboards.
  onNudge?: (id: string, by: -1 | 1) => void
  sortable?: boolean
}

function TaskRowInner({
  task,
  list,
  tags,
  kidsTotal,
  kidsDone,
  selected,
  suggestedProject,
  showDay,
  onToggle,
  onOpen,
  onMove,
  onAcceptTriage,
  onDismissTriage,
  onNudge,
}: TaskRowProps) {
  const [leaving, setLeaving] = useState(false)
  const [whenOpen, setWhenOpen] = useState(false)
  const [dx, setDx] = useState(0)
  const swipe = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const swiped = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const done = task.completed || leaving
  const late = !task.completed && !!task.due_at && isOverdue(task.due_at)
  const dueText = task.completed || !task.due_at ? null : showDay ? formatDue(task.due_at) : timeLabel(task.due_at)
  const source = task.link ? navItemFor(task.link.split('?')[0]) : undefined

  function toggle() {
    if (leaving) return
    if (task.completed) return onToggle(task.id)
    setLeaving(true)
    timer.current = setTimeout(() => {
      onToggle(task.id)
      setLeaving(false)
    }, SETTLE_MS)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.target !== e.currentTarget) return
    if (e.key === 'x' || e.key === ' ') {
      e.preventDefault()
      toggle()
    } else if (e.key === 'd') {
      e.preventDefault()
      setWhenOpen(true)
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && onNudge) {
      e.preventDefault()
      e.stopPropagation()
      onNudge(task.id, e.key === 'ArrowUp' ? -1 : 1)
    }
  }

  const reveal = Math.min(1, Math.abs(dx) / SWIPE_PX)

  return (
    <div className="relative" style={{ borderBottom: '1px solid var(--iven-hair)' }}>
      {dx !== 0 && (
        <div
          aria-hidden
          className="absolute inset-0 flex items-center justify-between px-5"
          style={{
            background: dx > 0 ? 'var(--iven-accent)' : 'var(--iven-hair)',
            color: dx > 0 ? 'var(--iven-on-accent)' : 'var(--iven-text)',
          }}
        >
          <Check size={20} style={{ opacity: dx > 0 ? reveal : 0 }} />
          <CalendarDays size={20} style={{ opacity: dx < 0 ? reveal : 0 }} />
        </div>
      )}
      <div
        className="group relative flex items-start gap-1 rounded-lg pr-1"
        style={{
          background: selected ? 'color-mix(in srgb, var(--iven-accent) 16%, var(--iven-bg))' : 'var(--iven-bg)',
          transform: dx ? `translateX(${dx}px)` : undefined,
          transition: swipe.current?.on ? 'none' : 'transform 180ms ease-out',
          touchAction: 'pan-y',
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none',
        }}
        // Touch only: right completes, left picks a day.
        onTouchStart={e => {
          swiped.current = false
          swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false }
        }}
        onTouchMove={e => {
          const s = swipe.current
          if (!s) return
          const mx = e.touches[0].clientX - s.x
          const my = e.touches[0].clientY - s.y
          if (!s.on) {
            if (Math.abs(my) > 10) return void (swipe.current = null)
            if (Math.abs(mx) < 12) return
            s.on = true
          }
          swiped.current = true
          setDx(Math.max(-120, Math.min(120, mx)))
        }}
        onTouchEnd={() => {
          swipe.current = null
          if (dx > SWIPE_PX) toggle()
          else if (dx < -SWIPE_PX && !task.completed) setWhenOpen(true)
          setDx(0)
        }}
        onTouchCancel={() => {
          swipe.current = null
          setDx(0)
        }}
      >
        <button
          onClick={toggle}
          role="checkbox"
          aria-checked={done}
          aria-label={task.title}
          data-done={done}
          className="td-check td-focus flex h-12 w-11 flex-shrink-0 items-center justify-center rounded-lg"
        >
          <span
            className="flex h-[22px] w-[22px] items-center justify-center rounded-full transition-colors"
            style={{
              border: `${task.priority === 1 ? 2 : 1.5}px solid ${
                done || task.priority === 1 ? 'var(--iven-accent)' : 'color-mix(in srgb, var(--iven-soft) 70%, transparent)'
              }`,
              background: done ? 'var(--iven-accent)' : 'transparent',
            }}
          >
            <Check size={14} strokeWidth={3} style={{ color: 'var(--iven-on-accent)' }} />
          </span>
        </button>

        <button
          data-task-id={task.id}
          onKeyDown={onKeyDown}
          onClick={() => !swiped.current && onOpen(task.id)}
          className="td-focus min-w-0 flex-1 rounded-lg py-3 text-left"
          aria-label={`Open ${task.title}`}
        >
          <span className="block text-[16px] leading-6 [overflow-wrap:anywhere]">
            <span
              className="td-title"
              data-done={done}
              style={{ color: done ? 'var(--iven-soft)' : 'var(--iven-text)' }}
            >
              {task.title}
            </span>
          </span>
          {(dueText || list || source || task.recurrence_id || kidsTotal > 0 || task.notes || tags.length > 0 || task.pinned) && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] leading-5" style={{ color: 'var(--iven-soft)' }}>
              {dueText && (
                <span style={late ? { color: 'var(--iven-late)', fontWeight: 600 } : undefined}>{dueText}</span>
              )}
              {task.pinned && !done && <Meta icon={<Flag size={13} />}>Focus</Meta>}
              {list && (
                <Meta icon={<span className="h-2 w-2 rounded-full" style={{ background: list.color }} />}>{list.name}</Meta>
              )}
              {kidsTotal > 0 && <Meta icon={<ListChecks size={14} />}>{kidsDone}/{kidsTotal}</Meta>}
              {task.recurrence_id && <Repeat size={13} aria-label="Repeats" />}
              {task.notes && <StickyNote size={13} aria-label="Has notes" />}
              {tags.map(t => <span key={t.id}>#{t.name}</span>)}
              {source && <Meta icon={<source.icon size={13} />}>{navName(source)}</Meta>}
            </span>
          )}
        </button>

        {task.link && source && (
          <Link
            href={task.link}
            aria-label={`Open in ${navName(source)}`}
            className="td-focus flex h-12 w-9 flex-shrink-0 items-center justify-center rounded-lg"
            style={{ color: 'var(--iven-soft)' }}
          >
            <ArrowUpRight size={17} />
          </Link>
        )}
        {!task.completed && (
          <WhenMenu due={task.due_at} open={whenOpen} onOpenChange={setWhenOpen} onChange={(d, label) => onMove(task.id, d, label)}>
            <button
              aria-label={`Change date of ${task.title}`}
              className="td-focus flex h-12 w-10 flex-shrink-0 items-center justify-center rounded-lg max-sm:pointer-events-none max-sm:w-0 max-sm:opacity-0 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
              style={{ color: 'var(--iven-soft)' }}
            >
              <CalendarDays size={18} strokeWidth={1.7} />
            </button>
          </WhenMenu>
        )}
      </div>

      {task.triage_suggestion && !task.completed && (
        <Suggestion task={task} project={suggestedProject} onAccept={onAcceptTriage} onDismiss={onDismissTriage} />
      )}
    </div>
  )
}

function Meta({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex flex-shrink-0" aria-hidden>{icon}</span>
      {children}
    </span>
  )
}

// What the nightly triage proposed, spelled out so it can be judged before it
// is applied.
function Suggestion({
  task,
  project,
  onAccept,
  onDismiss,
}: {
  task: Todo
  project?: string
  onAccept: (id: string) => void
  onDismiss: (id: string) => void
}) {
  const s = task.triage_suggestion!
  const parts = [project, s.due_at && formatDue(s.due_at), s.priority === 1 && 'Important'].filter(Boolean)
  if (!parts.length) return null
  return (
    <div className="flex flex-wrap items-center gap-x-1 pb-2 pl-12 text-[13px]" style={{ color: 'var(--iven-soft)' }}>
      <span className="mr-2">Suggested: {parts.join(', ')}</span>
      <button onClick={() => onAccept(task.id)} className="td-focus min-h-9 rounded-lg px-2 font-semibold underline underline-offset-4" style={{ color: 'var(--iven-text)' }}>
        Apply
      </button>
      <button onClick={() => onDismiss(task.id)} className="td-focus min-h-9 rounded-lg px-2">
        Dismiss
      </button>
    </div>
  )
}

function SortableRow(props: TaskRowProps) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.task.id })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      style={{
        transform: CSS.Transform.toString(transform ? { ...transform, scaleX: 1, scaleY: 1 } : null),
        transition,
        position: 'relative',
        zIndex: isDragging ? 5 : undefined,
        boxShadow: isDragging ? '0 10px 30px rgba(0,0,0,0.2)' : undefined,
      }}
    >
      <TaskRowInner {...props} />
    </div>
  )
}

// Memoized: with stable handlers, a row re-renders only when its own task,
// project, tags or subtask counts change.
const TaskRow = memo(function TaskRow(props: TaskRowProps) {
  return props.sortable ? <SortableRow {...props} /> : <TaskRowInner {...props} />
})

export default TaskRow
