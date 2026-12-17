'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, CalendarDays, Check, Flag, Folder, Plus, Repeat, Star, Trash2, X } from 'lucide-react'
import { navItemFor, navName } from '@/components/iven/nav-registry'
import WhenMenu from './WhenMenu'
import { formatDue } from '@/lib/todo/dates'
import { describeRecurrence } from '@/lib/todo/recurrence'
import { MAX_PINS, type TodoStore } from '@/lib/todo/store'
import type { Recurrence, Tag, Todo, TodoList } from '@/types/todo'

const SAVE_AFTER_MS = 700

// Saves as you type. There is no Save button to forget.
export default function TaskDetail({
  task,
  lists,
  tags,
  tagIds,
  subtasks,
  recurrence,
  actions,
  onClose,
}: {
  task: Todo
  lists: TodoList[]
  tags: Tag[]
  tagIds: string[]
  subtasks: Todo[]
  recurrence: Recurrence | null
  actions: TodoStore
  onClose: () => void
}) {
  const [title, setTitle] = useState(task.title)
  const [notes, setNotes] = useState(task.notes ?? '')
  const [step, setStep] = useState('')
  const [pinsFull, setPinsFull] = useState(false)
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const notesRef = useRef<HTMLTextAreaElement>(null)

  // Latest drafts, so closing the panel mid-word still saves them.
  const latest = useRef({ title, notes, task })
  latest.current = { title, notes, task }
  const flush = useCallback(() => {
    const { title, notes, task } = latest.current
    const patch: { title?: string; notes?: string | null } = {}
    if (title.trim() && title.trim() !== task.title) patch.title = title.trim()
    if ((notes.trim() || null) !== task.notes) patch.notes = notes.trim() || null
    if (Object.keys(patch).length) void actions.updateTask(task.id, patch)
  }, [actions])
  useEffect(() => {
    const t = setTimeout(flush, SAVE_AFTER_MS)
    return () => clearTimeout(t)
  }, [title, notes, flush])
  useEffect(() => flush, [flush])

  useEffect(() => {
    for (const el of [titleRef.current, notesRef.current]) {
      if (!el) continue
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    }
  }, [title, notes])

  const list = lists.find(l => l.id === task.list_id)
  const source = task.link ? navItemFor(task.link.split('?')[0]) : undefined
  const usedTags = tags.filter(t => tagIds.includes(t.id))
  const stepsDone = subtasks.filter(s => s.completed).length

  async function addStep() {
    const text = step.trim()
    if (!text) return
    setStep('')
    await actions.addTask({ title: text, parent_task_id: task.id, list_id: task.list_id })
  }

  return (
    <div className="flex flex-col font-ui" style={{ color: 'var(--iven-text)' }}>
      <div className="flex items-start gap-1">
        <button
          role="checkbox"
          aria-checked={task.completed}
          aria-label={task.completed ? 'Reopen task' : 'Complete task'}
          data-done={task.completed}
          onClick={() => {
            flush()
            if (task.completed) void actions.toggle(task.id)
            else {
              void actions.completeWithUndo(task.id)
              onClose()
            }
          }}
          className="td-check td-focus flex h-11 w-10 flex-shrink-0 items-center justify-center rounded-lg"
        >
          <span
            className="flex h-[22px] w-[22px] items-center justify-center rounded-full"
            style={{ border: '1.5px solid var(--iven-accent)', background: task.completed ? 'var(--iven-accent)' : 'transparent' }}
          >
            <Check size={14} strokeWidth={3} style={{ color: 'var(--iven-on-accent)' }} />
          </span>
        </button>
        <textarea
          ref={titleRef}
          rows={1}
          aria-label="Title"
          value={title}
          onChange={e => setTitle(e.target.value.replace(/\n/g, ' '))}
          onBlur={flush}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
          className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-2 text-[19px] font-semibold leading-7 outline-none"
        />
        <button onClick={onClose} aria-label="Close" className="td-focus flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg">
          <X size={20} />
        </button>
      </div>

      <textarea
        ref={notesRef}
        rows={2}
        aria-label="Notes"
        placeholder="Notes"
        value={notes}
        onChange={e => setNotes(e.target.value)}
        onBlur={flush}
        className="mb-3 ml-10 resize-none overflow-hidden bg-transparent text-[15px] leading-6 outline-none placeholder:text-[var(--iven-soft)]"
      />

      <section aria-label="Steps" className="mb-3 ml-1">
        {subtasks.map(s => (
          <div key={s.id} className="group flex items-start" style={{ borderBottom: '1px solid var(--iven-hair)' }}>
            <button
              role="checkbox"
              aria-checked={s.completed}
              aria-label={s.title}
              data-done={s.completed}
              onClick={() => void actions.toggle(s.id)}
              className="td-check td-focus flex h-11 w-9 flex-shrink-0 items-center justify-center rounded-lg"
            >
              <span
                className="flex h-[18px] w-[18px] items-center justify-center rounded-full"
                style={{
                  border: `1.5px solid ${s.completed ? 'var(--iven-accent)' : 'color-mix(in srgb, var(--iven-soft) 70%, transparent)'}`,
                  background: s.completed ? 'var(--iven-accent)' : 'transparent',
                }}
              >
                <Check size={11} strokeWidth={3.2} style={{ color: 'var(--iven-on-accent)' }} />
              </span>
            </button>
            <StepTitle step={s} onSave={t => void actions.updateTask(s.id, { title: t })} />
            <button
              onClick={() => actions.removeTask(s.id)}
              aria-label={`Delete step ${s.title}`}
              className="td-focus flex h-11 w-9 flex-shrink-0 items-center justify-center rounded-lg focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
              style={{ color: 'var(--iven-soft)' }}
            >
              <X size={15} />
            </button>
          </div>
        ))}
        <div className="flex items-center">
          <span className="flex h-11 w-9 flex-shrink-0 items-center justify-center" style={{ color: 'var(--iven-soft)' }}>
            <Plus size={16} aria-hidden />
          </span>
          <input
            value={step}
            onChange={e => setStep(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && void addStep()}
            onBlur={() => void addStep()}
            aria-label="Add a step"
            placeholder={subtasks.length ? `Add a step (${stepsDone} of ${subtasks.length} done)` : 'Add a step'}
            className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--iven-soft)]"
          />
        </div>
      </section>

      <div className="flex flex-col" style={{ borderTop: '1px solid var(--iven-hair)' }}>
        <WhenMenu
          align="start"
          due={task.due_at}
          onChange={due => void actions.updateTask(task.id, { due_at: due })}
          rrule={recurrence?.rrule ?? null}
          onRepeat={rule => void actions.setRecurrence(task.id, rule)}
        >
          <button className="td-focus flex min-h-12 items-center gap-3 rounded-lg px-2.5 text-left text-[15px]">
            <CalendarDays size={18} strokeWidth={1.7} style={{ color: 'var(--iven-soft)' }} aria-hidden />
            <span className="flex-1">{task.due_at ? formatDue(task.due_at) : 'Add a date'}</span>
            {recurrence && (
              <span className="flex items-center gap-1.5 text-[13px]" style={{ color: 'var(--iven-soft)' }}>
                <Repeat size={13} aria-hidden /> {describeRecurrence(recurrence.rrule)}
              </span>
            )}
          </button>
        </WhenMenu>

        <label className="relative flex min-h-12 items-center gap-3 rounded-lg px-2.5 text-[15px] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--iven-accent)]">
          <Folder size={18} strokeWidth={1.7} style={{ color: 'var(--iven-soft)' }} aria-hidden />
          {list ? list.name : 'Add to a project'}
          <select
            aria-label="Project"
            value={task.list_id ?? ''}
            onChange={e => void actions.updateTask(task.id, { list_id: e.target.value || null })}
            className="absolute inset-0 cursor-pointer opacity-0"
          >
            <option value="">No project</option>
            {lists.map(l => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap gap-1 py-1">
          <button
            className="td-chip td-focus"
            data-on={task.priority === 1}
            aria-pressed={task.priority === 1}
            onClick={() => void actions.updateTask(task.id, { priority: task.priority === 1 ? 0 : 1 })}
          >
            <Flag size={15} fill={task.priority === 1 ? 'currentColor' : 'none'} aria-hidden /> Important
          </button>
          <button
            className="td-chip td-focus"
            data-on={task.pinned}
            aria-pressed={task.pinned}
            onClick={() => setPinsFull(!actions.togglePin(task.id))}
          >
            <Star size={15} fill={task.pinned ? 'currentColor' : 'none'} aria-hidden /> Keep on top
          </button>
          {usedTags.map(t => (
            <button
              key={t.id}
              className="td-chip td-focus"
              data-on
              aria-label={`Remove tag ${t.name}`}
              onClick={() => void actions.setTags(task.id, tagIds.filter(id => id !== t.id))}
            >
              #{t.name} <X size={13} aria-hidden />
            </button>
          ))}
          <TagInput
            tags={tags.filter(t => !tagIds.includes(t.id))}
            onAdd={async name => {
              const tag = await actions.createTag(name)
              if (tag && !tagIds.includes(tag.id)) await actions.setTags(task.id, [...tagIds, tag.id])
            }}
          />
        </div>
        {pinsFull && (
          <p role="status" className="px-2.5 pb-2 text-[13px]" style={{ color: 'var(--iven-late)' }}>
            Only {MAX_PINS} tasks can stay on top. Take one off first.
          </p>
        )}

        {source && task.link && (
          <Link href={task.link} className="td-focus flex min-h-12 items-center gap-3 rounded-lg px-2.5 text-[15px]">
            <source.icon size={18} strokeWidth={1.7} style={{ color: 'var(--iven-soft)' }} aria-hidden />
            <span className="flex-1">Open in {navName(source)}</span>
            <ArrowUpRight size={16} aria-hidden />
          </Link>
        )}
        <button
          onClick={() => {
            onClose()
            actions.removeTask(task.id)
          }}
          className="td-focus flex min-h-12 items-center gap-3 rounded-lg px-2.5 text-left text-[15px]"
          style={{ color: 'var(--iven-late)' }}
        >
          <Trash2 size={18} strokeWidth={1.7} aria-hidden /> Delete task
        </button>
      </div>
    </div>
  )
}

function StepTitle({ step, onSave }: { step: Todo; onSave: (title: string) => void }) {
  const [text, setText] = useState(step.title)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => setText(step.title), [step.title])
  useEffect(() => {
    if (!ref.current) return
    ref.current.style.height = 'auto'
    ref.current.style.height = `${ref.current.scrollHeight}px`
  }, [text])
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label="Step"
      value={text}
      onChange={e => setText(e.target.value)}
      onBlur={() => (text.trim() ? text.trim() !== step.title && onSave(text.trim()) : setText(step.title))}
      onKeyDown={e => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        e.currentTarget.blur()
      }}
      className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-2.5 text-[15px] leading-6 outline-none"
      style={step.completed ? { color: 'var(--iven-soft)', textDecoration: 'line-through' } : undefined}
    />
  )
}

function TagInput({ tags, onAdd }: { tags: Tag[]; onAdd: (name: string) => Promise<void> }) {
  const [text, setText] = useState('')
  function commit() {
    const name = text.trim().replace(/^#/, '')
    setText('')
    if (name) void onAdd(name)
  }
  return (
    <>
      <input
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && commit()}
        onBlur={commit}
        list="todo-tags"
        aria-label="Add a tag"
        placeholder="# Tag"
        className="h-9 w-24 rounded-lg bg-transparent px-2.5 text-[14px] outline-none placeholder:text-[var(--iven-soft)]"
      />
      <datalist id="todo-tags">
        {tags.map(t => <option key={t.id} value={t.name} />)}
      </datalist>
    </>
  )
}
