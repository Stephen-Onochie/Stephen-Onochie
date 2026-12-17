'use client'

import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { ArrowUp, CalendarDays, Flag, Folder, Plus, Repeat, X } from 'lucide-react'
import WhenMenu from './WhenMenu'
import { formatDue } from '@/lib/todo/dates'
import { parseTodoInput, splitLines } from '@/lib/todo/parse'
import { defaultDue, findProject, resolveQuickAdd, type AddOverrides } from '@/lib/todo/quick-add'
import { describeRecurrence } from '@/lib/todo/recurrence'
import type { AddTaskInput } from '@/lib/todo/store'
import type { TodoList, ViewId } from '@/types/todo'

export interface ComposerHandle {
  focus: () => void
}

// One line in, one task out. Type the details ("call Samson tmrw 3pm") or tap
// the chips; the chips always show what will be saved.
const Composer = forwardRef<
  ComposerHandle,
  {
    lists: TodoList[]
    view: ViewId
    onAdd: (input: AddTaskInput) => Promise<unknown> | void
    autoFocus?: boolean
    // Keep the chips showing even when empty and unfocused.
    expanded?: boolean
  }
>(function Composer({ lists, view, onAdd, autoFocus, expanded }, ref) {
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState('')
  const [overrides, setOverrides] = useState<AddOverrides>({})
  const [focused, setFocused] = useState(false)
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), [])

  const parsed = useMemo(() => (draft.trim() ? parseTodoInput(draft) : null), [draft])
  const due = overrides.due_at !== undefined ? overrides.due_at : parsed?.dueAt ?? defaultDue(view)
  const project =
    overrides.list_id !== undefined
      ? lists.find(l => l.id === overrides.list_id)
      : findProject(lists, parsed?.project ?? null) ?? lists.find(l => l.id === view)
  const priority = overrides.priority ?? parsed?.priority ?? 0
  const showChips = expanded || focused || !!draft || Object.keys(overrides).length > 0

  async function submit() {
    const text = draft.trim()
    if (!text) return inputRef.current?.focus()
    const kept = overrides
    setDraft('')
    setOverrides({})
    inputRef.current?.focus()
    const input = await resolveQuickAdd(text, { lists, view, overrides: kept })
    if (input) await onAdd(input)
  }

  // A pasted list becomes one task per line, in the order it was written.
  async function paste(e: React.ClipboardEvent) {
    const lines = splitLines(e.clipboardData.getData('text'))
    if (lines.length < 2) return
    e.preventDefault()
    const kept = overrides
    setOverrides({})
    for (const line of lines.reverse()) {
      const input = await resolveQuickAdd(line, { lists, view, overrides: kept })
      if (input) await onAdd(input)
    }
  }

  return (
    <div
      ref={boxRef}
      onFocus={() => setFocused(true)}
      onBlur={e => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
      className="rounded-xl"
      style={{ background: 'var(--iven-raised)', border: `1px solid ${focused ? 'var(--iven-accent)' : 'var(--iven-hair)'}` }}
    >
      <div className="flex items-center gap-3 pl-4 pr-2">
        <Plus size={18} className="flex-shrink-0" style={{ color: 'var(--iven-soft)' }} aria-hidden />
        <input
          ref={inputRef}
          autoFocus={autoFocus}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onPaste={e => void paste(e)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) void submit()
            if (e.key === 'Escape') {
              setDraft('')
              setOverrides({})
              e.currentTarget.blur()
            }
          }}
          enterKeyHint="done"
          autoComplete="off"
          placeholder="Add a task"
          aria-label="Add a task"
          className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none"
          style={{ color: 'var(--iven-text)' }}
        />
        <button
          onClick={() => void submit()}
          aria-label="Add"
          tabIndex={draft.trim() ? 0 : -1}
          className="td-focus flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg transition-opacity"
          style={{ opacity: draft.trim() ? 1 : 0, pointerEvents: draft.trim() ? 'auto' : 'none' }}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}>
            <ArrowUp size={18} strokeWidth={2.4} />
          </span>
        </button>
      </div>

      {showChips && (
        <div className="flex flex-wrap items-center gap-1 px-2 pb-2">
          <WhenMenu align="start" due={due} onChange={d => setOverrides(o => ({ ...o, due_at: d }))}>
            <button className="td-chip td-focus" data-on={!!due}>
              <CalendarDays size={15} aria-hidden /> {due ? formatDue(due) : 'Date'}
            </button>
          </WhenMenu>
          {parsed?.rrule && (
            <span className="td-chip" data-on>
              <Repeat size={15} aria-hidden /> {describeRecurrence(parsed.rrule)}
            </span>
          )}
          <label className="td-chip td-focus relative" data-on={!!project}>
            <Folder size={15} aria-hidden /> {project ? project.name : 'Project'}
            <select
              aria-label="Project"
              value={project?.id ?? ''}
              onChange={e => setOverrides(o => ({ ...o, list_id: e.target.value || null }))}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              <option value="">No project</option>
              {lists.map(l => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </label>
          <button
            className="td-chip td-focus"
            data-on={priority === 1}
            aria-pressed={priority === 1}
            onClick={() => setOverrides(o => ({ ...o, priority: priority === 1 ? 0 : 1 }))}
          >
            <Flag size={15} fill={priority === 1 ? 'currentColor' : 'none'} aria-hidden /> Important
          </button>
          {Object.keys(overrides).length > 0 && (
            <button className="td-chip td-focus" onClick={() => setOverrides({})} aria-label="Clear choices">
              <X size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  )
})

export default Composer
