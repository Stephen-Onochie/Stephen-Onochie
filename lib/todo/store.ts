'use client'

import { useSyncExternalStore } from 'react'
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import {
  completeTask,
  createList,
  createRecurrence,
  createTag,
  createTodo,
  deleteList,
  deleteTodo,
  fetchCompletedBefore,
  fetchLists,
  fetchRecurrences,
  fetchTags,
  fetchTaskTagMap,
  fetchTodos,
  nextListColor,
  setTaskTags,
  uncompleteTask,
  updateList,
  updateRecurrence,
  updateTodo,
  type TodoPatch,
} from '@/lib/todo/supabase'
import { topPosition } from '@/lib/todo/selectors'
import type { Recurrence, Tag, Todo, TodoList, TodoSource } from '@/types/todo'

// One client-side cache of the Todo module for the whole tab. Every surface
// (module page, dashboard widget, Native Clock) reads it through useTodos(), so
// a change made in one shows in the others, and every write goes through the
// same optimistic path: apply locally, send, and on failure say so and resync.

export const MAX_PINS = 3
// Completed tasks older than this are loaded on demand.
export const COMPLETED_WINDOW_DAYS = 30
const OLDER_PAGE = 100
const UNDO_MS = 5000

export interface TodoNotice {
  id: number
  kind: 'error' | 'info'
  message: string
  actionLabel?: string
  onAction?: () => void
}

export interface TodoState {
  lists: TodoList[]
  todos: Todo[]
  tags: Tag[]
  recurrences: Recurrence[]
  taskTagMap: Record<string, string[]>
  loading: boolean
  error: string | null
  notice: TodoNotice | null
  older: 'idle' | 'loading' | 'exhausted'
}

export interface AddTaskInput {
  title: string
  due_at?: string | null
  list_id?: string | null
  priority?: number
  source?: TodoSource
  parent_task_id?: string | null
  tagNames?: string[]
}

export interface TaskDetailInput {
  title: string
  notes: string | null
  list_id: string | null
  due_at: string | null
  priority: number
  tagIds: string[]
  recurrence: { rrule: string | null; regenerateOnComplete: boolean }
}

const INITIAL: TodoState = {
  lists: [],
  todos: [],
  tags: [],
  recurrences: [],
  taskTagMap: {},
  loading: true,
  error: null,
  notice: null,
  older: 'idle',
}

function windowStart(): Date {
  return new Date(Date.now() - COMPLETED_WINDOW_DAYS * 86_400_000)
}

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every(x => b.includes(x))
}

export class TodoStore {
  private state: TodoState = INITIAL
  private listeners = new Set<() => void>()
  private supabase: SupabaseClient = createClient()
  private channel: RealtimeChannel | null = null
  private stopTimer: ReturnType<typeof setTimeout> | null = null
  private auxTimer: ReturnType<typeof setTimeout> | null = null
  private noticeTimer: ReturnType<typeof setTimeout> | null = null
  private noticeSeq = 0
  private loadedOnce = false
  // Deletes waiting out their undo window: hidden locally, not yet sent.
  private pendingDeletes = new Map<string, { timer: ReturnType<typeof setTimeout>; rows: Todo[] }>()

  // --- subscription plumbing ---------------------------------------------------

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    if (this.stopTimer) {
      clearTimeout(this.stopTimer)
      this.stopTimer = null
    }
    if (this.listeners.size === 1 && !this.channel) this.start()
    return () => {
      this.listeners.delete(listener)
      // Deferred so a remount (route change, StrictMode) keeps the connection.
      if (this.listeners.size === 0) this.stopTimer = setTimeout(() => this.stop(), 2000)
    }
  }

  getSnapshot = (): TodoState => this.state

  private set(patch: Partial<TodoState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach(l => l())
  }

  private start() {
    void this.load()
    this.channel = this.supabase
      .channel('todo-store')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todos' }, payload => {
        if (payload.eventType === 'DELETE') this.dropTodos([(payload.old as { id: string }).id])
        else this.upsertTodos([payload.new as Todo])
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todo_lists' }, this.reloadAuxSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tags' }, this.reloadAuxSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_tags' }, this.reloadAuxSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recurrences' }, this.reloadAuxSoon)
      .subscribe()
    window.addEventListener('pagehide', this.flushDeletes)
  }

  private stop() {
    this.stopTimer = null
    if (this.listeners.size > 0) return
    this.flushDeletes()
    if (this.channel) void this.supabase.removeChannel(this.channel)
    this.channel = null
    window.removeEventListener('pagehide', this.flushDeletes)
  }

  // --- loading -----------------------------------------------------------------

  load = async (): Promise<void> => {
    try {
      const [lists, todos] = await Promise.all([
        fetchLists(this.supabase),
        fetchTodos(this.supabase, windowStart()),
      ])
      // Keep older completed tasks the user already paged in.
      const fresh = new Set(todos.map(t => t.id))
      const cutoff = windowStart().toISOString()
      const paged = this.state.todos.filter(
        t => !fresh.has(t.id) && t.completed && !!t.completed_at && t.completed_at < cutoff
      )
      this.loadedOnce = true
      this.set({ lists, todos: this.withoutPending([...todos, ...paged]), loading: false, error: null })
      await this.reloadAux()
    } catch (e) {
      console.error('todo load failed', e)
      if (this.loadedOnce) this.notify({ kind: 'error', message: 'Could not refresh tasks.' })
      else this.set({ loading: false, error: e instanceof Error ? e.message : 'Failed to load tasks.' })
    }
  }

  // Tags, recurrences and the task-tag map are additive: a failure here must
  // never blank the task list.
  private reloadAux = async (): Promise<void> => {
    const [lists, tags, recurrences, taskTagMap] = await Promise.all([
      fetchLists(this.supabase).catch(() => null),
      fetchTags(this.supabase).catch(() => null),
      fetchRecurrences(this.supabase).catch(() => null),
      fetchTaskTagMap(this.supabase).catch(() => null),
    ])
    this.set({
      ...(lists ? { lists } : {}),
      ...(tags ? { tags } : {}),
      ...(recurrences ? { recurrences } : {}),
      ...(taskTagMap ? { taskTagMap } : {}),
    })
  }

  private reloadAuxSoon = () => {
    if (this.auxTimer) clearTimeout(this.auxTimer)
    this.auxTimer = setTimeout(() => void this.reloadAux(), 400)
  }

  loadOlderCompleted = async (): Promise<void> => {
    if (this.state.older !== 'idle') return
    this.set({ older: 'loading' })
    const oldest = this.state.todos.reduce<string | null>(
      (min, t) => (t.completed && t.completed_at && (!min || t.completed_at < min) ? t.completed_at : min),
      null
    )
    try {
      const rows = await fetchCompletedBefore(
        this.supabase,
        oldest ? new Date(oldest) : windowStart(),
        OLDER_PAGE
      )
      this.upsertTodos(rows)
      this.set({ older: rows.length < OLDER_PAGE ? 'exhausted' : 'idle' })
    } catch {
      this.set({ older: 'idle' })
      this.notify({ kind: 'error', message: 'Could not load older tasks.' })
    }
  }

  // --- local state helpers -----------------------------------------------------

  private withoutPending(rows: Todo[]): Todo[] {
    if (this.pendingDeletes.size === 0) return rows
    const hidden = new Set<string>()
    this.pendingDeletes.forEach(p => p.rows.forEach(r => hidden.add(r.id)))
    return rows.filter(r => !hidden.has(r.id))
  }

  private upsertTodos(rows: Todo[]) {
    const incoming = this.withoutPending(rows)
    if (!incoming.length) return
    const byId = new Map(incoming.map(r => [r.id, r]))
    const next = this.state.todos.map(t => {
      const row = byId.get(t.id)
      if (!row) return t
      byId.delete(t.id)
      return { ...t, ...row }
    })
    this.set({ todos: [...Array.from(byId.values()), ...next] })
  }

  private dropTodos(ids: string[]) {
    const gone = new Set(ids)
    const todos = this.state.todos.filter(t => !gone.has(t.id) && !(t.parent_task_id && gone.has(t.parent_task_id)))
    if (todos.length !== this.state.todos.length) this.set({ todos })
  }

  private patchTodo(id: string, patch: Partial<Todo>) {
    this.set({ todos: this.state.todos.map(t => (t.id === id ? { ...t, ...patch } : t)) })
  }

  private find(id: string): Todo | undefined {
    return this.state.todos.find(t => t.id === id)
  }

  // --- notices -----------------------------------------------------------------

  private notify(notice: Omit<TodoNotice, 'id'>, ms = UNDO_MS) {
    if (this.noticeTimer) clearTimeout(this.noticeTimer)
    const id = ++this.noticeSeq
    this.set({ notice: { ...notice, id } })
    this.noticeTimer = setTimeout(() => {
      if (this.state.notice?.id === id) this.set({ notice: null })
    }, ms)
  }

  dismissNotice = () => {
    if (this.noticeTimer) clearTimeout(this.noticeTimer)
    this.set({ notice: null })
  }

  // A write that failed has left the optimistic state wrong: say so and resync.
  private async attempt(run: () => Promise<void>, message: string): Promise<boolean> {
    try {
      await run()
      return true
    } catch (e) {
      console.error(message, e)
      this.notify({ kind: 'error', message })
      await this.load()
      return false
    }
  }

  // --- tasks -------------------------------------------------------------------

  addTask = async (input: AddTaskInput): Promise<string | null> => {
    const title = input.title.trim()
    if (!title) return null
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const position = topPosition(this.state.todos)
    const optimistic: Todo = {
      id,
      user_id: '',
      list_id: input.list_id ?? null,
      title,
      notes: null,
      due_at: input.due_at ?? null,
      completed: false,
      completed_at: null,
      priority: input.priority ?? 0,
      pinned: false,
      position,
      parent_task_id: input.parent_task_id ?? null,
      recurrence_id: null,
      source: input.source ?? 'manual',
      triage_suggestion: null,
      created_at: now,
    }
    this.set({ todos: [optimistic, ...this.state.todos] })

    const ok = await this.attempt(async () => {
      const saved = await createTodo(this.supabase, {
        id,
        title,
        due_at: input.due_at,
        list_id: input.list_id,
        priority: input.priority,
        parent_task_id: input.parent_task_id,
        source: input.source,
        position,
      })
      this.upsertTodos([saved])

      if (input.tagNames?.length) {
        const tagIds: string[] = []
        for (const name of input.tagNames) {
          const tag =
            this.state.tags.find(t => t.name.toLowerCase() === name.toLowerCase()) ??
            (await this.insertTag(name))
          if (!tagIds.includes(tag.id)) tagIds.push(tag.id)
        }
        this.set({ taskTagMap: { ...this.state.taskTagMap, [id]: tagIds } })
        await setTaskTags(this.supabase, id, tagIds)
      }
    }, 'Could not save that task.')
    return ok ? id : null
  }

  toggle = async (id: string): Promise<void> => {
    const task = this.find(id)
    if (!task) return

    if (task.completed) {
      this.patchTodo(id, { completed: false, completed_at: null })
      await this.attempt(async () => {
        const res = await uncompleteTask(this.supabase, id)
        this.upsertTodos([res.task])
        if (res.removedCloneId) this.dropTodos([res.removedCloneId])
      }, 'Could not reopen that task.')
      return
    }

    this.patchTodo(id, { completed: true, completed_at: new Date().toISOString() })
    await this.attempt(async () => {
      // An inactive rule is not in the cache; undefined lets completeTask look it up.
      const recurrence = task.recurrence_id
        ? this.state.recurrences.find(r => r.id === task.recurrence_id)
        : null
      const res = await completeTask(this.supabase, task, { recurrence })
      this.upsertTodos(res.clone ? [res.task, res.clone] : [res.task])
      if (res.clone) {
        const tagIds = this.state.taskTagMap[id]
        if (tagIds?.length) this.set({ taskTagMap: { ...this.state.taskTagMap, [res.clone.id]: tagIds } })
      }
      if (res.completedParentId) {
        this.patchTodo(res.completedParentId, { completed: true, completed_at: new Date().toISOString() })
      }
    }, 'Could not complete that task.')
  }

  updateTask = async (id: string, patch: TodoPatch): Promise<void> => {
    this.patchTodo(id, patch)
    await this.attempt(() => updateTodo(this.supabase, id, patch), 'Could not save that change.')
  }

  // Hidden at once, deleted for real when the undo window closes.
  removeTask = (id: string): void => {
    const task = this.find(id)
    if (!task) return
    const rows = this.state.todos.filter(t => t.id === id || t.parent_task_id === id)
    const timer = setTimeout(() => void this.commitDelete(id), UNDO_MS)
    this.pendingDeletes.set(id, { timer, rows })
    this.set({ todos: this.withoutPending(this.state.todos) })
    this.notify({
      kind: 'info',
      message: `Deleted “${task.title}”`,
      actionLabel: 'UNDO',
      onAction: () => this.undoDelete(id),
    })
  }

  private undoDelete(id: string) {
    const pending = this.pendingDeletes.get(id)
    if (!pending) return
    clearTimeout(pending.timer)
    this.pendingDeletes.delete(id)
    this.set({ todos: [...pending.rows, ...this.state.todos] })
    this.dismissNotice()
  }

  private async commitDelete(id: string) {
    const pending = this.pendingDeletes.get(id)
    if (!pending) return
    clearTimeout(pending.timer)
    try {
      await deleteTodo(this.supabase, id)
      this.pendingDeletes.delete(id)
    } catch (e) {
      console.error('todo delete failed', e)
      this.pendingDeletes.delete(id)
      this.notify({ kind: 'error', message: 'Could not delete that task.' })
      await this.load()
    }
  }

  private flushDeletes = () => {
    Array.from(this.pendingDeletes.keys()).forEach(id => void this.commitDelete(id))
  }

  // False when Focus is already full.
  togglePin = (id: string): boolean => {
    const task = this.find(id)
    if (!task) return true
    if (!task.pinned) {
      const pinned = this.state.todos.filter(t => t.pinned && !t.completed && !t.parent_task_id).length
      if (pinned >= MAX_PINS) return false
    }
    void this.updateTask(id, { pinned: !task.pinned })
    return true
  }

  reorder = (id: string, position: number): void => {
    void this.updateTask(id, { position })
  }

  saveDetail = async (id: string, input: TaskDetailInput): Promise<void> => {
    const task = this.find(id)
    if (!task) return
    const fields = {
      title: input.title,
      notes: input.notes,
      list_id: input.list_id,
      due_at: input.due_at,
      priority: input.priority,
    }
    const tagsChanged = !sameSet(this.state.taskTagMap[id] ?? [], input.tagIds)
    this.patchTodo(id, fields)
    if (tagsChanged) this.set({ taskTagMap: { ...this.state.taskTagMap, [id]: input.tagIds } })

    await this.attempt(async () => {
      const rule = input.recurrence.rrule?.trim() || null
      const current = this.state.recurrences.find(r => r.id === task.recurrence_id) ?? null
      let recurrenceId = task.recurrence_id

      if (!rule) {
        if (task.recurrence_id) {
          await updateRecurrence(this.supabase, task.recurrence_id, { active: false })
          this.set({ recurrences: this.state.recurrences.filter(r => r.id !== task.recurrence_id) })
          recurrenceId = null
        }
      } else if (current && current.rrule === rule) {
        // Same rule: at most the regenerate flag changed. No new series.
        if (current.regenerate_on_complete !== input.recurrence.regenerateOnComplete) {
          const regenerate_on_complete = input.recurrence.regenerateOnComplete
          await updateRecurrence(this.supabase, current.id, { regenerate_on_complete })
          this.set({
            recurrences: this.state.recurrences.map(r =>
              r.id === current.id ? { ...r, regenerate_on_complete } : r
            ),
          })
        }
      } else {
        const created = await createRecurrence(this.supabase, {
          rrule: rule,
          regenerate_on_complete: input.recurrence.regenerateOnComplete,
        })
        if (task.recurrence_id) {
          await updateRecurrence(this.supabase, task.recurrence_id, { active: false })
        }
        this.set({
          recurrences: [...this.state.recurrences.filter(r => r.id !== task.recurrence_id), created],
        })
        recurrenceId = created.id
      }

      await updateTodo(this.supabase, id, { ...fields, recurrence_id: recurrenceId })
      this.patchTodo(id, { recurrence_id: recurrenceId })
      if (tagsChanged) await setTaskTags(this.supabase, id, input.tagIds)
    }, 'Could not save that task.')
  }

  acceptTriage = (id: string): void => {
    const task = this.find(id)
    const s = task?.triage_suggestion
    if (!task || !s) return
    void this.updateTask(id, {
      list_id: s.project_id ?? task.list_id,
      priority: s.priority ?? task.priority,
      due_at: s.due_at ?? task.due_at,
      triage_suggestion: null,
    })
  }

  dismissTriage = (id: string): void => {
    void this.updateTask(id, { triage_suggestion: null })
  }

  // --- tags --------------------------------------------------------------------

  private async insertTag(name: string): Promise<Tag> {
    const tag = await createTag(this.supabase, { name })
    if (!this.state.tags.some(t => t.id === tag.id)) this.set({ tags: [...this.state.tags, tag] })
    return tag
  }

  createTag = async (name: string): Promise<Tag | null> => {
    const existing = this.state.tags.find(t => t.name.toLowerCase() === name.toLowerCase())
    if (existing) return existing
    let tag: Tag | null = null
    await this.attempt(async () => {
      tag = await this.insertTag(name)
    }, 'Could not create that tag.')
    return tag
  }

  // --- projects ----------------------------------------------------------------

  createList = async (name: string, emoji: string): Promise<string | null> => {
    const id = crypto.randomUUID()
    const lists = this.state.lists
    const draft = {
      id,
      name,
      emoji,
      color: nextListColor(lists),
      sort_order: lists.reduce((max, l) => Math.max(max, l.sort_order + 1), 0),
    }
    this.set({
      lists: [
        ...lists,
        { ...draft, user_id: '', icon: null, module_link: null, created_at: new Date().toISOString() },
      ],
    })
    const ok = await this.attempt(async () => {
      const saved = await createList(this.supabase, draft)
      this.set({ lists: this.state.lists.map(l => (l.id === id ? saved : l)) })
    }, 'Could not create that project.')
    return ok ? id : null
  }

  updateList = async (id: string, patch: { name?: string; emoji?: string }): Promise<void> => {
    this.set({ lists: this.state.lists.map(l => (l.id === id ? { ...l, ...patch } : l)) })
    await this.attempt(() => updateList(this.supabase, id, patch), 'Could not save that project.')
  }

  // The project's tasks stay, in the Inbox.
  deleteList = async (id: string): Promise<void> => {
    this.set({
      lists: this.state.lists.filter(l => l.id !== id),
      todos: this.state.todos.map(t => (t.list_id === id ? { ...t, list_id: null } : t)),
    })
    await this.attempt(() => deleteList(this.supabase, id), 'Could not delete that project.')
  }
}

let store: TodoStore | null = null

export function getTodoStore(): TodoStore {
  return (store ??= new TodoStore())
}

const getServerSnapshot = () => INITIAL

// State plus the store's actions. The actions are stable references, so they
// can be passed straight to memoized rows.
export function useTodos(): TodoState & { actions: TodoStore } {
  const actions = getTodoStore()
  const state = useSyncExternalStore(actions.subscribe, actions.getSnapshot, getServerSnapshot)
  return { ...state, actions }
}
