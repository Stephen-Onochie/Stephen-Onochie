import type { SupabaseClient } from '@supabase/supabase-js'
import type { Todo, TodoList } from '@/types/todo'
import { todayEastern } from '@/lib/dates'
import { easternDayBounds } from '@/lib/todo/dates'
import { nextOccurrence } from '@/lib/todo/recurrence'
import { completeTask, setTaskTags, uncompleteTask, DEFAULT_TAG_COLOR } from '@/lib/todo/supabase'

// Service-role Todo CRUD scoped to a single owner uid. Used by the Todo MCP
// tools and the nightly triage cron — machine-to-machine callers with no browser
// session, so RLS is bypassed and every query is explicitly filtered by user_id.
// TODO_USER_ID falls back to HEALTH_USER_ID (both are the site owner's uid).

export function todoUserId(): string {
  const id = process.env.TODO_USER_ID || process.env.HEALTH_USER_ID
  if (!id) throw new Error('TODO_USER_ID (or HEALTH_USER_ID) is not configured')
  return id
}

export async function adminListProjects(db: SupabaseClient): Promise<TodoList[]> {
  const { data, error } = await db
    .from('todo_lists')
    .select('*')
    .eq('user_id', todoUserId())
    .order('sort_order', { ascending: true })
  if (error) throw error
  return (data as TodoList[]) ?? []
}

export interface TaskListFilter {
  bucket?: 'today' | 'inbox'
  project?: string // project name or id
  status?: 'todo' | 'done'
  due_before?: string // ISO
  limit?: number
}

async function resolveProjectId(db: SupabaseClient, project?: string): Promise<string | null | undefined> {
  if (!project) return undefined
  const projects = await adminListProjects(db)
  const match = projects.find(
    p => p.id === project || p.name.toLowerCase() === project.toLowerCase()
  )
  if (!match) throw new Error(`Project not found: ${project}`)
  return match.id
}

export async function adminListTasks(
  db: SupabaseClient,
  filter: TaskListFilter = {}
): Promise<Todo[]> {
  let q = db.from('todos').select('*').eq('user_id', todoUserId())

  if (filter.status === 'done') q = q.eq('completed', true)
  else if (filter.status === 'todo') q = q.eq('completed', false)

  // Same meaning as the site's views (lib/todo/selectors.ts).
  if (filter.bucket === 'inbox') q = q.is('list_id', null).is('due_at', null)
  if (filter.due_before) q = q.lte('due_at', filter.due_before)

  if (filter.project) {
    const pid = await resolveProjectId(db, filter.project)
    if (pid) q = q.eq('list_id', pid)
  }
  if (filter.bucket === 'today') {
    const { start, end } = easternDayBounds()
    q = q.lt('due_at', end.toISOString())
    // Overdue work is still today's, but only while it is open.
    q = q.or(`completed.eq.false,due_at.gte.${start.toISOString()}`)
  }

  q = q.order('due_at', { ascending: true, nullsFirst: false }).limit(filter.limit ?? 50)
  const { data, error } = await q
  if (error) throw error
  return (data as Todo[]) ?? []
}

export async function adminSearchTasks(db: SupabaseClient, query: string): Promise<Todo[]> {
  const { data, error } = await db
    .from('todos')
    .select('*')
    .eq('user_id', todoUserId())
    .ilike('title', `%${query}%`)
    .order('created_at', { ascending: false })
    .limit(25)
  if (error) throw error
  return (data as Todo[]) ?? []
}

export interface TaskAddInput {
  title: string
  due?: string | null
  priority?: number
  project?: string
  tags?: string[]
  recurrence?: string // RRULE
}

export async function adminAddTask(db: SupabaseClient, input: TaskAddInput): Promise<Todo> {
  const userId = todoUserId()
  const listId = input.project ? await resolveProjectId(db, input.project) : null

  let recurrenceId: string | null = null
  if (input.recurrence) {
    const next = nextOccurrence(input.recurrence)
    const { data: rec, error: recErr } = await db
      .from('recurrences')
      .insert({
        user_id: userId,
        rrule: input.recurrence,
        anchor_date: todayEastern(),
        regenerate_on_complete: true,
        next_occurrence: next ? next.toISOString() : null,
      })
      .select('id')
      .single()
    if (recErr) throw recErr
    recurrenceId = (rec as { id: string }).id
  }

  const { data, error } = await db
    .from('todos')
    .insert({
      user_id: userId,
      title: input.title,
      due_at: input.due ?? null,
      priority: input.priority ?? 0,
      list_id: listId ?? null,
      recurrence_id: recurrenceId,
      source: 'mcp',
    })
    .select('*')
    .single()
  if (error) throw error
  const task = data as Todo

  if (input.tags?.length) {
    await setTaskTags(db, task.id, await resolveTagIds(db, input.tags), userId)
  }
  return task
}

// Resolves tag names to ids, creating the ones that don't exist yet.
async function resolveTagIds(db: SupabaseClient, tagNames: string[]): Promise<string[]> {
  const userId = todoUserId()
  const { data, error } = await db.from('tags').select('id, name').eq('user_id', userId)
  if (error) throw error
  const byName = new Map(((data as { id: string; name: string }[]) ?? []).map(t => [t.name.toLowerCase(), t.id]))
  const ids: string[] = []
  for (const raw of tagNames) {
    const name = raw.trim().replace(/^#/, '')
    if (!name) continue
    let id = byName.get(name.toLowerCase())
    if (!id) {
      const { data: created, error: createErr } = await db
        .from('tags')
        .insert({ user_id: userId, name, color: DEFAULT_TAG_COLOR })
        .select('id')
        .single()
      if (createErr) throw createErr
      id = (created as { id: string }).id
      byName.set(name.toLowerCase(), id)
    }
    ids.push(id)
  }
  return ids
}

// Completes by id, or by fuzzy title match if no id given. Runs the same
// completeTask as the UI, so repeating tasks regenerate with their tags.
export async function adminCompleteTask(
  db: SupabaseClient,
  ref: { task_id?: string; title?: string }
): Promise<Todo> {
  const userId = todoUserId()
  let task: Todo | null = null
  if (ref.task_id) {
    const { data } = await db
      .from('todos')
      .select('*')
      .eq('id', ref.task_id)
      .eq('user_id', userId)
      .maybeSingle()
    task = data as Todo | null
  } else if (ref.title) {
    const matches = await adminSearchTasks(db, ref.title)
    task = matches.find(t => !t.completed) ?? matches[0] ?? null
  }
  if (!task) throw new Error('Task not found')

  return (await completeTask(db, task, { userId })).task
}

export interface TaskUpdateInput {
  task_id: string
  title?: string
  notes?: string | null
  due?: string | null
  priority?: number
  pinned?: boolean
  project?: string
  completed?: boolean
}

export async function adminUpdateTask(db: SupabaseClient, input: TaskUpdateInput): Promise<Todo> {
  const userId = todoUserId()
  const patch: Record<string, unknown> = {}
  if (input.title !== undefined) patch.title = input.title
  if (input.notes !== undefined) patch.notes = input.notes
  if (input.due !== undefined) patch.due_at = input.due
  if (input.priority !== undefined) patch.priority = input.priority
  if (input.pinned !== undefined) patch.pinned = input.pinned
  if (input.project !== undefined) {
    patch.list_id = input.project ? await resolveProjectId(db, input.project) : null
  }

  const { data, error } = Object.keys(patch).length
    ? await db.from('todos').update(patch).eq('id', input.task_id).eq('user_id', userId).select('*').single()
    : await db.from('todos').select('*').eq('id', input.task_id).eq('user_id', userId).single()
  if (error) throw error
  const task = data as Todo

  if (input.completed === undefined || input.completed === task.completed) return task
  return input.completed
    ? (await completeTask(db, task, { userId })).task
    : (await uncompleteTask(db, task.id, userId)).task
}
