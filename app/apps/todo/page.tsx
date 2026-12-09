'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import IvenModule from '@/components/iven/IvenModule'
import { createClient } from '@/lib/supabase/client'
import CommandPalette from '@/components/todo/CommandPalette'
import ProjectDialog from '@/components/todo/ProjectDialog'
import QuickAdd from '@/components/todo/QuickAdd'
import TaskDetailDialog from '@/components/todo/TaskDetailDialog'
import TaskList from '@/components/todo/TaskList'
import TodoToast from '@/components/todo/TodoToast'
import ViewTabs, { TagFilter } from '@/components/todo/ViewTabs'
import WeeklyReview from '@/components/todo/WeeklyReview'
import {
  getNotificationSupport,
  requestNotificationPermission,
  scheduleDueReminders,
} from '@/lib/todo/notifications'
import { pushConfigured, pushSubscribed, subscribePush } from '@/lib/todo/push'
import { resolveQuickAdd } from '@/lib/todo/quick-add'
import { childrenByParent, selectView, viewCounts } from '@/lib/todo/selectors'
import { MAX_PINS, useTodos } from '@/lib/todo/store'
import type { TodoList, ViewId } from '@/types/todo'

export default function TodoPage() {
  const { lists, todos, tags, recurrences, taskTagMap, loading, error, notice, older, actions } = useTodos()
  const [view, setView] = useState<ViewId>('today')
  const [filterTagId, setFilterTagId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [projectDialog, setProjectDialog] = useState<{ project: TodoList | null } | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [pinWarning, setPinWarning] = useState(false)
  const [doneOpen, setDoneOpen] = useState(false)
  const [notifyState, setNotifyState] = useState('default')
  const quickAddRef = useRef<HTMLInputElement>(null)

  // With Web Push on, the server sends due reminders (tab open or not), so the
  // in-tab timers stay off to avoid notifying twice.
  const [pushOn, setPushOn] = useState<boolean | null>(null)
  useEffect(() => {
    setNotifyState(getNotificationSupport())
    pushSubscribed().then(setPushOn, () => setPushOn(false))
  }, [])
  useEffect(() => {
    if (pushOn === false) return scheduleDueReminders(todos)
  }, [todos, pushOn])

  async function enableReminders() {
    try {
      if (pushConfigured()) setPushOn(await subscribePush(createClient()))
      else await requestNotificationPermission()
    } catch (e) {
      console.error('enabling reminders failed', e)
    }
    setNotifyState(getNotificationSupport())
  }

  // A project deleted (here or in another tab) while it is open falls back to Today.
  useEffect(() => {
    if (!loading && view !== 'today' && view !== 'inbox' && !lists.some(l => l.id === view)) setView('today')
  }, [loading, lists, view])

  const selection = useMemo(
    () => selectView(todos, { view, tagId: filterTagId, taskTagMap }),
    [todos, view, filterTagId, taskTagMap]
  )
  const counts = useMemo(() => viewCounts(todos), [todos])
  const total = selection.pinned.length + selection.active.length + selection.done.length

  const addFromText = useCallback(
    async (text: string) => {
      const input = await resolveQuickAdd(text, { lists, view })
      if (input) await actions.addTask(input)
    },
    [actions, lists, view]
  )

  const onPin = useCallback(
    (id: string) => {
      if (actions.togglePin(id)) return
      setPinWarning(true)
      setTimeout(() => setPinWarning(false), 2500)
    },
    [actions]
  )

  const handlers = useMemo(
    () => ({
      onToggle: actions.toggle,
      onEdit: setEditingId,
      onPin,
      onRemove: actions.removeTask,
      onAcceptTriage: actions.acceptTriage,
      onDismissTriage: actions.dismissTriage,
    }),
    [actions, onPin]
  )

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(true)
        return
      }
      const el = e.target as HTMLElement | null
      const typing = !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)
      if (typing || editingId || projectDialog || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'n') {
        e.preventDefault()
        quickAddRef.current?.focus()
      } else if (e.key === '/') {
        e.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editingId, projectDialog])

  const editing = editingId ? todos.find(t => t.id === editingId) ?? null : null
  const editingChildren = useMemo(
    () => (editingId ? childrenByParent(todos).get(editingId) ?? [] : []),
    [todos, editingId]
  )

  return (
    <IvenModule
      index={3}
      title="Todo"
      right={
        <span className="font-mono text-[11px] tracking-[1px]" style={{ color: 'var(--iven-muted)' }}>
          {selection.done.length} / {total} DONE
        </span>
      }
    >
      <div className="mx-auto w-full max-w-3xl">
      <ViewTabs
        view={view}
        lists={lists}
        counts={counts}
        onSelect={setView}
        onNewProject={() => setProjectDialog({ project: null })}
        onEditProject={project => setProjectDialog({ project })}
      />
      <TagFilter tags={tags} selected={filterTagId} onSelect={setFilterTagId} />
      </div>

      <div className="mx-auto w-full max-w-3xl">
        <div
          className="rounded-[18px] pb-2"
          style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)' }}
        >
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="mx-6 my-3 h-12 animate-pulse rounded-lg"
                style={{ background: 'var(--iven-grid)', opacity: 0.3 }}
              />
            ))
          ) : error ? (
            <div className="py-12 text-center font-inter text-sm" style={{ color: 'var(--iven-muted)' }}>
              {error}
            </div>
          ) : total === 0 ? (
            <div className="py-12 text-center font-mono text-[11px] tracking-[1px]" style={{ color: 'var(--iven-muted)' }}>
              {view === 'today' ? 'NOTHING DUE TODAY' : 'NO TASKS'}
            </div>
          ) : (
            <TaskList
              selection={selection}
              todos={todos}
              tags={tags}
              taskTagMap={taskTagMap}
              handlers={handlers}
              doneOpen={doneOpen}
              onToggleDone={() => setDoneOpen(o => !o)}
              onReorder={actions.reorder}
              footer={
                view !== 'today' && older !== 'exhausted' ? (
                  <button
                    onClick={actions.loadOlderCompleted}
                    disabled={older === 'loading'}
                    className="w-full px-6 py-3 text-left font-mono text-[10px] tracking-[1.5px]"
                    style={{ color: 'var(--iven-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
                  >
                    {older === 'loading' ? 'LOADING…' : 'SHOW OLDER COMPLETED →'}
                  </button>
                ) : null
              }
            />
          )}

          <QuickAdd ref={quickAddRef} lists={lists} onAdd={addFromText} />
        </div>

        {pinWarning && (
          <div role="status" className="mt-3 font-mono text-[10px] tracking-[1px]" style={{ color: 'var(--iven-warn)' }}>
            FOCUS HOLDS AT MOST {MAX_PINS}. UNPIN ONE FIRST.
          </div>
        )}

        {(notifyState === 'default' || (notifyState === 'granted' && pushOn === false && pushConfigured())) && (
          <button
            onClick={enableReminders}
            className="mt-3 font-mono text-[10px] tracking-[1.5px]"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--iven-muted)' }}
          >
            {notifyState === 'default' ? 'ENABLE DUE REMINDERS →' : 'GET REMINDERS WITH THE TAB CLOSED →'}
          </button>
        )}

        <WeeklyReview todos={todos} recurrences={recurrences} />
      </div>

      {editing && (
        <TaskDetailDialog
          key={editing.id}
          task={editing}
          lists={lists}
          allTags={tags}
          taskTagIds={taskTagMap[editing.id] ?? []}
          subtasks={editingChildren}
          recurrence={recurrences.find(r => r.id === editing.recurrence_id) ?? null}
          onClose={() => setEditingId(null)}
          onSave={payload => {
            void actions.saveDetail(editing.id, payload)
            setEditingId(null)
          }}
          onDelete={() => {
            actions.removeTask(editing.id)
            setEditingId(null)
          }}
          onCreateTag={actions.createTag}
          onAddSubtask={title =>
            void actions.addTask({ title, parent_task_id: editing.id, list_id: editing.list_id })
          }
          onToggleSubtask={child => void actions.toggle(child.id)}
        />
      )}

      {projectDialog && (
        <ProjectDialog
          project={projectDialog.project}
          onClose={() => setProjectDialog(null)}
          onSave={async (name, emoji) => {
            const project = projectDialog.project
            setProjectDialog(null)
            if (project) {
              await actions.updateList(project.id, { name, emoji })
            } else {
              const id = await actions.createList(name, emoji)
              if (id) setView(id)
            }
          }}
          onDelete={
            projectDialog.project
              ? () => {
                  void actions.deleteList(projectDialog.project!.id)
                  setProjectDialog(null)
                  setView('inbox')
                }
              : undefined
          }
        />
      )}

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        lists={lists}
        todos={todos}
        onAdd={addFromText}
        onJump={setView}
        onSelectTask={t => setEditingId(t.id)}
      />

      <TodoToast notice={notice} onDismiss={actions.dismissNotice} />
    </IvenModule>
  )
}
