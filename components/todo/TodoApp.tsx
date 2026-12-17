'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import * as Dialog from '@radix-ui/react-dialog'
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { ChevronDown, Keyboard, Pencil } from 'lucide-react'
import { useIvenDarkMode } from '@/components/iven/IvenDarkModeContext'
import Composer, { type ComposerHandle } from './Composer'
import FromApps from './FromApps'
import ProjectDialog from './ProjectDialog'
import { Rail, SMART_VIEWS, ViewStrip } from './Rail'
import Reminders from './Reminders'
import Shortcuts from './Shortcuts'
import TaskDetail from './TaskDetail'
import TaskRow, { type RowHandlers } from './TaskRow'
import TodoToast from './TodoToast'
import { useAgenda } from '@/hooks/useAgenda'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { easternDateStr } from '@/lib/dates'
import { dayChoices, isDueToday, moveToDay } from '@/lib/todo/dates'
import { defaultDue } from '@/lib/todo/quick-add'
import { childrenByParent, groupView, positionForMove, selectView, viewCounts, type TaskGroup } from '@/lib/todo/selectors'
import { useTodos } from '@/lib/todo/store'
import { computeWeeklyReview } from '@/lib/todo/weekly-review'
import type { Todo, TodoList, ViewId } from '@/types/todo'

const EMPTY: Record<string, string> = {
  today: 'Nothing left for today.',
  upcoming: 'Nothing scheduled after today.',
  inbox: 'Inbox is empty. Tasks with no date or project land here.',
  all: 'No open tasks.',
  done: 'Nothing finished in the last 30 days.',
}

// The open view and task live in the address bar, so a link can point at either
// and the back button closes a task. history.* keeps it client-side.
function useUrlState() {
  const params = useSearchParams()
  const view: ViewId = params.get('view') ?? 'today'
  const taskId = params.get('task')
  const set = useCallback((next: { view?: ViewId; task?: string | null }, mode: 'push' | 'replace' = 'replace') => {
    const p = new URLSearchParams(window.location.search)
    if (next.view !== undefined) {
      if (next.view === 'today') p.delete('view')
      else p.set('view', next.view)
    }
    if (next.task !== undefined) {
      if (next.task) p.set('task', next.task)
      else p.delete('task')
    }
    const q = p.toString()
    window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', `/apps/todo${q ? `?${q}` : ''}`)
  }, [])
  return { view, taskId, set }
}

export default function TodoApp() {
  const { lists, todos, tags, recurrences, taskTagMap, loading, error, notice, older, actions } = useTodos()
  const { view, taskId, set } = useUrlState()
  const { dark } = useIvenDarkMode()
  const wide = useMediaQuery('(min-width: 1180px)')
  const agendaItems = useAgenda()
  const [projectDialog, setProjectDialog] = useState<{ project: TodoList | null } | null>(null)
  const [doneOpen, setDoneOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const composerRef = useRef<ComposerHandle>(null)

  // Sections depend on what day it is, so a tab left open must notice midnight.
  const [day, setDay] = useState(() => easternDateStr())
  useEffect(() => {
    const id = setInterval(() => setDay(easternDateStr()), 60_000)
    return () => clearInterval(id)
  }, [])

  const list = lists.find(l => l.id === view)
  const smart = SMART_VIEWS.find(v => v.id === view)
  // A project deleted while it is open falls back to Today.
  useEffect(() => {
    if (!loading && !list && !smart) set({ view: 'today' })
  }, [loading, list, smart, set])

  const selection = useMemo(() => selectView(todos, { view }), [todos, view, day]) // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => groupView(selection, view), [selection, view])
  const counts = useMemo(() => viewCounts(todos), [todos, day]) // eslint-disable-line react-hooks/exhaustive-deps
  const kids = useMemo(() => childrenByParent(todos), [todos])
  const listById = useMemo(() => new Map(lists.map(l => [l.id, l])), [lists])
  const openCount = selection.pinned.length + selection.active.length

  // Once an item has been taken on as a task, the task is the one to look at.
  const agenda = useMemo(() => {
    const taken = new Set(todos.filter(t => t.link && (!t.completed || (t.completed_at && isDueToday(t.completed_at)))).map(t => `${t.link} ${t.title}`))
    return agendaItems.filter(i => !taken.has(`${i.href} ${i.title}`))
  }, [agendaItems, todos])

  const task = taskId ? todos.find(t => t.id === taskId) : undefined
  const open = useCallback((id: string) => set({ task: id }, 'push'), [set])
  const close = useCallback(() => set({ task: null }), [set])
  // The open task was deleted here or on another device.
  useEffect(() => {
    if (!loading && taskId && !task) close()
  }, [loading, taskId, task, close])

  const handlers: RowHandlers = useMemo(
    () => ({
      onToggle: id => {
        const t = actions.getSnapshot().todos.find(x => x.id === id)
        void (t?.completed ? actions.toggle(id) : actions.completeWithUndo(id))
      },
      onOpen: open,
      onMove: (id, due, label) => void actions.reschedule([{ id, due_at: due }], label),
      onAcceptTriage: actions.acceptTriage,
      onDismissTriage: actions.dismissTriage,
    }),
    [actions, open]
  )

  // Mouse drags at once; touch needs a long press, so a swipe or scroll that
  // starts on a row is never taken for a drag.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 260, tolerance: 8 } })
  )
  const move = useCallback(
    (tasks: Todo[], id: string, overId: string) => {
      const position = positionForMove(tasks, id, overId)
      if (position !== null) actions.reorder(id, position)
    },
    [actions]
  )

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      const el = e.target as HTMLElement
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable
      if (e.key === 'Escape' && taskId && !document.querySelector('[role="dialog"]')) return close()
      if (typing || projectDialog || helpOpen || el.closest('[role="dialog"]')) return

      const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-task-id]'))
      const at = rows.indexOf(el)
      const id = at >= 0 ? el.dataset.taskId! : null
      const step = e.key === 'ArrowDown' || e.key === 'j' ? 1 : e.key === 'ArrowUp' || e.key === 'k' ? -1 : 0
      if (step) {
        e.preventDefault()
        rows[at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + step))]?.focus()
        return
      }
      if (e.key === 'n') {
        e.preventDefault()
        composerRef.current?.focus()
      } else if (e.key === '?') {
        setHelpOpen(true)
      } else if (/^[1-5]$/.test(e.key)) {
        set({ view: SMART_VIEWS[Number(e.key) - 1].id, task: null })
      } else if (id && (e.key === 't' || e.key === 'm')) {
        const choice = dayChoices()[e.key === 't' ? 0 : 1]
        const due = actions.getSnapshot().todos.find(t => t.id === id)?.due_at ?? null
        rows[at + 1 < rows.length ? at + 1 : at - 1]?.focus()
        void actions.reschedule([{ id, due_at: moveToDay(due, choice.date) }], choice.label.toLowerCase())
      } else if (id && (e.key === 'Backspace' || e.key === 'Delete')) {
        e.preventDefault()
        rows[at + 1 < rows.length ? at + 1 : at - 1]?.focus()
        actions.removeTask(id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [actions, close, helpOpen, projectDialog, set, taskId])

  function moveOverdue(tasks: Todo[]) {
    const today = easternDateStr()
    void actions.reschedule(tasks.map(t => ({ id: t.id, due_at: moveToDay(t.due_at, today) })), 'today')
  }

  function row(t: Todo, group: TaskGroup | null) {
    const children = kids.get(t.id)
    const tasks = group?.tasks ?? []
    const i = tasks.indexOf(t)
    return (
      <TaskRow
        key={t.id}
        task={t}
        list={view === t.list_id ? undefined : listById.get(t.list_id ?? '')}
        suggestedProject={listById.get(t.triage_suggestion?.project_id ?? '')?.name}
        tags={tagsFor(t.id)}
        kidsTotal={children?.length ?? 0}
        kidsDone={children?.filter(k => k.completed).length ?? 0}
        selected={t.id === taskId}
        showDay={!group || group.id === 'overdue' || group.id === 'open' || (view === 'all' && group.id === 'upcoming')}
        sortable={group?.sortable}
        onNudge={group?.sortable ? (id, by) => tasks[i + by] && move(tasks, id, tasks[i + by].id) : undefined}
        {...handlers}
      />
    )
  }
  const tagCache = useRef(new Map<string, { key: string; value: typeof tags }>())
  // Same array for the same tags, so memoized rows stay put.
  function tagsFor(id: string) {
    const ids = taskTagMap[id] ?? []
    const key = `${ids.join()}|${tags.length}`
    const hit = tagCache.current.get(id)
    if (hit?.key === key) return hit.value
    const value = tags.filter(t => ids.includes(t.id))
    tagCache.current.set(id, { key, value })
    return value
  }

  const detail = task && (
    <TaskDetail
      key={task.id}
      task={task}
      lists={lists}
      tags={tags}
      tagIds={taskTagMap[task.id] ?? []}
      subtasks={kids.get(task.id) ?? []}
      recurrence={recurrences.find(r => r.id === task.recurrence_id) ?? null}
      actions={actions}
      onClose={close}
    />
  )

  const doneToday = view === 'today' ? selection.done.filter(t => t.completed_at && isDueToday(t.completed_at)).length : 0
  const heading = list?.name ?? smart?.label ?? 'Today'
  const rail = {
    view,
    lists,
    counts,
    onSelect: (v: ViewId) => set({ view: v, task: null }),
    onNewProject: () => setProjectDialog({ project: null }),
  }

  return (
    <div className="mx-auto flex w-full max-w-[1320px] font-ui" style={{ color: 'var(--iven-text)' }}>
      <div className="hidden w-[232px] flex-shrink-0 px-4 pb-8 pt-9 lg:block">
        <div className="sticky top-9">
          <Rail {...rail} onEditProject={project => setProjectDialog({ project })} />
        </div>
      </div>

      <div className="min-w-0 flex-1 px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
        <div className="mx-auto max-w-[680px]">
          <div className="lg:hidden">
            <ViewStrip {...rail} />
          </div>

          <header className="mb-4 mt-5 flex items-end justify-between gap-4 lg:mt-0">
            <div>
              <h1 className="flex items-center gap-2 text-[30px] font-bold leading-9 tracking-[-0.01em]">
                {heading}
                {list && (
                  <button
                    onClick={() => setProjectDialog({ project: list })}
                    aria-label={`Edit ${list.name}`}
                    className="td-focus flex h-10 w-10 items-center justify-center rounded-lg"
                    style={{ color: 'var(--iven-soft)' }}
                  >
                    <Pencil size={16} />
                  </button>
                )}
              </h1>
              {view === 'today' && (
                <p className="m-0 text-[15px]" style={{ color: 'var(--iven-soft)' }}>
                  {new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}
                </p>
              )}
              {view === 'done' && !loading && <WeekLine todos={todos} recurrences={recurrences} />}
            </div>
            {view === 'today' && !loading && openCount + doneToday > 0 && (
              <div className="w-28 flex-shrink-0 pb-1 text-right">
                <div className="mb-1.5 text-[13px] tabular-nums" style={{ color: 'var(--iven-soft)' }}>
                  {doneToday} of {openCount + doneToday} done
                </div>
                <div className="h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--iven-hair)' }}>
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{ width: `${(doneToday / (openCount + doneToday)) * 100}%`, background: 'var(--iven-accent)' }}
                  />
                </div>
              </div>
            )}
          </header>

          {view !== 'done' && <Composer ref={composerRef} lists={lists} view={view} onAdd={actions.addTask} />}

          <div className="mt-3">
            {loading ? (
              <div aria-label="Loading tasks" aria-busy>
                {[62, 44, 78, 53].map(w => (
                  <div key={w} className="flex h-12 items-center gap-3 pl-3" style={{ borderBottom: '1px solid var(--iven-hair)' }}>
                    <span className="h-[22px] w-[22px] rounded-full" style={{ border: '1.5px solid var(--iven-hair)' }} />
                    <span className="h-3 animate-pulse rounded" style={{ width: `${w}%`, background: 'var(--iven-hair)' }} />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="py-10 text-[15px]">
                <p className="mb-3">Your tasks didn’t load: {error}</p>
                <button onClick={() => void actions.load()} className="td-focus min-h-11 rounded-lg px-4 font-semibold" style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}>
                  Try again
                </button>
              </div>
            ) : groups.length === 0 ? (
              <p className="py-8 pl-3 text-[15px]" style={{ color: 'var(--iven-soft)' }}>
                {EMPTY[view] ?? 'No tasks in this project yet.'}
              </p>
            ) : (
              groups.map(g => (
                <section key={g.id} className="mb-6">
                  {g.label && (
                    <div className="flex min-h-10 items-center justify-between pl-3">
                      <h2 className="text-[14px] font-semibold" style={{ color: g.id === 'overdue' ? 'var(--iven-late)' : 'var(--iven-soft)' }}>
                        {g.label}
                      </h2>
                      {g.id === 'overdue' && (
                        <button onClick={() => moveOverdue(g.tasks)} className="td-focus min-h-10 rounded-lg px-3 text-[14px] font-semibold">
                          Move {g.tasks.length === 1 ? 'it' : `all ${g.tasks.length}`} to today
                        </button>
                      )}
                    </div>
                  )}
                  {g.sortable ? (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={({ active, over }: DragEndEvent) =>
                        over && active.id !== over.id && move(g.tasks, String(active.id), String(over.id))
                      }
                    >
                      <SortableContext items={g.tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                        {g.tasks.map(t => row(t, g))}
                      </SortableContext>
                    </DndContext>
                  ) : (
                    g.tasks.map(t => row(t, g))
                  )}
                </section>
              ))
            )}

            {view === 'today' && agenda.length > 0 && (
              <section className="mb-6">
                <h2 className="flex min-h-10 items-center pl-3 text-[14px] font-semibold" style={{ color: 'var(--iven-soft)' }}>
                  From your apps
                </h2>
                <FromApps
                  items={agenda}
                  onAdd={i => void actions.addTask({ title: i.title, due_at: defaultDue('today'), link: i.href })}
                />
              </section>
            )}

            {!loading && view !== 'done' && view !== 'all' && view !== 'upcoming' && selection.done.length > 0 && (
              <section>
                <button
                  onClick={() => setDoneOpen(o => !o)}
                  aria-expanded={doneOpen}
                  className="td-focus flex min-h-11 items-center gap-2 rounded-lg pl-3 pr-4 text-[14px] font-semibold"
                  style={{ color: 'var(--iven-soft)' }}
                >
                  Done, {selection.done.length}
                  <ChevronDown size={16} className="transition-transform" style={{ transform: doneOpen ? 'rotate(180deg)' : undefined }} aria-hidden />
                </button>
                {doneOpen && selection.done.map(t => row(t, null))}
              </section>
            )}

            {!loading && view === 'done' && older !== 'exhausted' && (
              <button onClick={() => void actions.loadOlderCompleted()} disabled={older === 'loading'} className="td-focus min-h-11 rounded-lg px-3 text-[14px] font-semibold disabled:opacity-60">
                {older === 'loading' ? 'Loading…' : 'Show older'}
              </button>
            )}

            <div className="flex flex-wrap items-center justify-between">
              <Reminders todos={todos} />
              <button
                onClick={() => setHelpOpen(true)}
                className="td-focus mt-6 hidden min-h-11 items-center gap-2.5 rounded-lg px-3 text-[14px] [@media(hover:hover)]:flex"
                style={{ color: 'var(--iven-soft)' }}
              >
                <Keyboard size={16} aria-hidden /> Shortcuts
              </button>
            </div>
          </div>
        </div>
      </div>

      {wide && detail && (
        <aside aria-label="Task" className="w-[372px] flex-shrink-0 px-5 pt-8" style={{ borderLeft: '1px solid var(--iven-hair)' }}>
          <div className="sticky top-8 max-h-[calc(100dvh-4rem)] overflow-y-auto pb-8">{detail}</div>
        </aside>
      )}
      {!wide && (
        <Dialog.Root open={!!detail} onOpenChange={o => !o && close()}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40" />
            <Dialog.Content
              data-iven-theme={dark ? 'dark' : 'light'}
              aria-describedby={undefined}
              // Opening a task to read it shouldn't throw up the keyboard.
              onOpenAutoFocus={e => e.preventDefault()}
              className="fixed inset-x-0 bottom-0 z-[61] mx-auto max-h-[88dvh] max-w-xl overflow-y-auto rounded-t-2xl p-3 sm:bottom-6 sm:rounded-2xl"
              style={{ background: 'var(--iven-raised)', paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
            >
              <Dialog.Title className="sr-only">Task</Dialog.Title>
              {detail}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      {projectDialog && (
        <ProjectDialog
          project={projectDialog.project}
          onClose={() => setProjectDialog(null)}
          onSave={async (name, color) => {
            const project = projectDialog.project
            setProjectDialog(null)
            if (project) await actions.updateList(project.id, { name, color })
            else {
              const id = await actions.createList(name, color)
              if (id) set({ view: id })
            }
          }}
          onDelete={
            projectDialog.project
              ? () => {
                  void actions.deleteList(projectDialog.project!.id)
                  setProjectDialog(null)
                  set({ view: 'today' })
                }
              : undefined
          }
        />
      )}
      {helpOpen && <Shortcuts onClose={() => setHelpOpen(false)} />}
      <TodoToast notice={notice} onDismiss={actions.dismissNotice} />
    </div>
  )
}

function WeekLine({ todos, recurrences }: { todos: Todo[]; recurrences: Parameters<typeof computeWeeklyReview>[1] }) {
  const review = useMemo(() => computeWeeklyReview(todos, recurrences), [todos, recurrences])
  const streak = review.habitStreaks[0]
  return (
    <p className="m-0 text-[15px]" style={{ color: 'var(--iven-soft)' }}>
      {review.completedCount} finished in the last 7 days
      {review.slipped.length > 0 && `, ${review.slipped.length} overdue`}
      {streak && streak.streak > 1 && `. ${streak.title}: ${streak.streak} days running`}
    </p>
  )
}
