import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  Todo,
  TodoInsert,
  TodoList,
  Tag,
  Recurrence,
  RecurrenceInsert,
} from '@/types/todo'
import { todayEastern } from '@/lib/dates'
import { nextDueAfterCompletion, nextOccurrence } from '@/lib/todo/recurrence'

// Todo data access, shared by the browser (RLS, signed-in user) and the
// service-role callers in lib/todo/admin.ts. Service-role callers pass
// `userId`; the browser omits it and the database uses auth.uid().

export const LIST_COLORS = ['#C9A84C', '#6B4F2A', '#8C7355', '#A8743B', '#7C8C5A', '#5A7C8C', '#9C4A3C', '#7A5C8E']
export const DEFAULT_TAG_COLOR = '#C9A84C'

// PostgREST caps a response at 1000 rows; anything that can grow reads in pages.
const PAGE = 1000

export function nextListColor(existing: TodoList[]): string {
  return LIST_COLORS[existing.length % LIST_COLORS.length]
}

async function requireUserId(supabase: SupabaseClient): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) throw new Error('Not signed in')
  return session.user.id
}

async function ownerId(db: SupabaseClient, userId?: string): Promise<string> {
  return userId ?? requireUserId(db)
}

type Paged = { range: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }> }

async function readAll<T>(build: () => Paged): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1)
    if (error) throw error
    const page = (data as T[]) ?? []
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

// --- Lists ---------------------------------------------------------------------

export async function fetchLists(supabase: SupabaseClient): Promise<TodoList[]> {
  const { data, error } = await supabase
    .from('todo_lists')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data as TodoList[]) ?? []
}

export async function createList(
  supabase: SupabaseClient,
  list: {
    id?: string
    name: string
    emoji: string
    color: string
    sort_order: number
    icon?: string | null
    module_link?: TodoList['module_link']
  }
): Promise<TodoList> {
  const userId = await requireUserId(supabase)
  const { data, error } = await supabase
    .from('todo_lists')
    .insert({
      ...(list.id ? { id: list.id } : {}),
      name: list.name,
      emoji: list.emoji,
      color: list.color,
      sort_order: list.sort_order,
      icon: list.icon ?? null,
      module_link: list.module_link ?? null,
      user_id: userId,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as TodoList
}

export async function updateList(
  supabase: SupabaseClient,
  id: string,
  patch: Partial<Pick<TodoList, 'name' | 'emoji' | 'color' | 'icon' | 'module_link' | 'sort_order'>>
): Promise<void> {
  const { error } = await supabase.from('todo_lists').update(patch).eq('id', id)
  if (error) throw error
}

// The project's tasks move to the Inbox (list_id is ON DELETE SET NULL).
export async function deleteList(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from('todo_lists').delete().eq('id', id)
  if (error) throw error
}

// --- Tasks ---------------------------------------------------------------------

// Every open task plus the ones completed since `completedSince`. Older
// completed tasks are read on demand with fetchCompletedBefore.
export async function fetchTodos(supabase: SupabaseClient, completedSince: Date): Promise<Todo[]> {
  const [open, done] = await Promise.all([
    readAll<Todo>(() =>
      supabase.from('todos').select('*').eq('completed', false).order('created_at', { ascending: false }).order('id')
    ),
    readAll<Todo>(() =>
      supabase
        .from('todos')
        .select('*')
        .eq('completed', true)
        .gte('completed_at', completedSince.toISOString())
        .order('completed_at', { ascending: false })
        .order('id')
    ),
  ])
  return [...open, ...done]
}

export async function fetchCompletedBefore(
  supabase: SupabaseClient,
  before: Date,
  limit: number
): Promise<Todo[]> {
  const { data, error } = await supabase
    .from('todos')
    .select('*')
    .eq('completed', true)
    .lt('completed_at', before.toISOString())
    .order('completed_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data as Todo[]) ?? []
}

export async function createTodo(
  supabase: SupabaseClient,
  item: TodoInsert,
  userId?: string
): Promise<Todo> {
  const owner = await ownerId(supabase, userId)
  const { data, error } = await supabase
    .from('todos')
    .insert({
      ...(item.id ? { id: item.id } : {}),
      title: item.title,
      notes: item.notes ?? null,
      due_at: item.due_at ?? null,
      list_id: item.list_id ?? null,
      priority: item.priority ?? 0,
      pinned: item.pinned ?? false,
      position: item.position ?? null,
      parent_task_id: item.parent_task_id ?? null,
      recurrence_id: item.recurrence_id ?? null,
      source: item.source ?? 'manual',
      ...(item.link ? { link: item.link } : {}),
      user_id: owner,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Todo
}

export type TodoPatch = Partial<
  Pick<
    Todo,
    | 'title'
    | 'notes'
    | 'due_at'
    | 'list_id'
    | 'priority'
    | 'pinned'
    | 'position'
    | 'parent_task_id'
    | 'recurrence_id'
    | 'triage_suggestion'
  >
>

// Completion is not a field edit: it goes through completeTask / uncompleteTask
// so recurrence and subtask rules always run.
export async function updateTodo(supabase: SupabaseClient, id: string, patch: TodoPatch): Promise<void> {
  const { error } = await supabase.from('todos').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteTodo(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from('todos').delete().eq('id', id)
  if (error) throw error
}

export interface CompleteResult {
  task: Todo
  // The next occurrence, when the task repeats.
  clone: Todo | null
  // The parent, when this was its last open subtask.
  completedParentId: string | null
}

// The single way a task becomes done, for every caller. Works out the next due
// time for a repeating task and hands the rest to complete_task, which marks it
// done, creates the next occurrence with its tags, and closes a finished parent
// in one transaction.
export async function completeTask(
  db: SupabaseClient,
  task: Pick<Todo, 'id' | 'due_at' | 'recurrence_id'>,
  opts: { userId?: string; recurrence?: Recurrence | null; now?: Date } = {}
): Promise<CompleteResult> {
  let nextDue: Date | null = null
  if (task.recurrence_id) {
    let recurrence = opts.recurrence
    if (recurrence === undefined) {
      const { data } = await db.from('recurrences').select('*').eq('id', task.recurrence_id).maybeSingle()
      recurrence = data as Recurrence | null
    }
    if (recurrence?.active && recurrence.regenerate_on_complete) {
      nextDue = nextDueAfterCompletion(recurrence.rrule, task.due_at, opts.now)
    }
  }

  const { data, error } = await db.rpc('complete_task', {
    p_task_id: task.id,
    p_next_due: nextDue ? nextDue.toISOString() : null,
    ...(opts.userId ? { p_user_id: opts.userId } : {}),
  })
  if (error) throw error
  const result = data as { task: Todo; clone: Todo | null; completed_parent_id: string | null }
  return { task: result.task, clone: result.clone, completedParentId: result.completed_parent_id }
}

// Reopens a task. The occurrence its completion spawned is removed again unless
// it has been edited or completed since.
export async function uncompleteTask(
  db: SupabaseClient,
  id: string,
  userId?: string
): Promise<{ task: Todo; removedCloneId: string | null }> {
  const { data, error } = await db.rpc('uncomplete_task', {
    p_task_id: id,
    ...(userId ? { p_user_id: userId } : {}),
  })
  if (error) throw error
  const result = data as { task: Todo; removed_clone_id: string | null }
  return { task: result.task, removedCloneId: result.removed_clone_id }
}

// --- Tags ----------------------------------------------------------------------

export async function fetchTags(supabase: SupabaseClient): Promise<Tag[]> {
  const { data, error } = await supabase.from('tags').select('*').order('name', { ascending: true })
  if (error) throw error
  return (data as Tag[]) ?? []
}

export async function createTag(
  supabase: SupabaseClient,
  tag: { id?: string; name: string; color?: string },
  userId?: string
): Promise<Tag> {
  const owner = await ownerId(supabase, userId)
  const { data, error } = await supabase
    .from('tags')
    .insert({
      ...(tag.id ? { id: tag.id } : {}),
      name: tag.name,
      color: tag.color ?? DEFAULT_TAG_COLOR,
      user_id: owner,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Tag
}

// Map of task_id -> tag_id[] for all of the user's tagged tasks.
export async function fetchTaskTagMap(supabase: SupabaseClient): Promise<Record<string, string[]>> {
  const rows = await readAll<{ task_id: string; tag_id: string }>(() =>
    supabase.from('task_tags').select('task_id, tag_id').order('task_id').order('tag_id')
  )
  const map: Record<string, string[]> = {}
  for (const row of rows) (map[row.task_id] ??= []).push(row.tag_id)
  return map
}

// Replaces the full tag set on a task, atomically.
export async function setTaskTags(
  db: SupabaseClient,
  taskId: string,
  tagIds: string[],
  userId?: string
): Promise<void> {
  const { error } = await db.rpc('set_task_tags', {
    p_task_id: taskId,
    p_tag_ids: tagIds,
    ...(userId ? { p_user_id: userId } : {}),
  })
  if (error) throw error
}

// --- Recurrences ---------------------------------------------------------------

export async function fetchRecurrences(supabase: SupabaseClient): Promise<Recurrence[]> {
  const { data, error } = await supabase.from('recurrences').select('*').eq('active', true)
  if (error) throw error
  return (data as Recurrence[]) ?? []
}

export async function createRecurrence(
  supabase: SupabaseClient,
  rec: RecurrenceInsert,
  userId?: string
): Promise<Recurrence> {
  const owner = await ownerId(supabase, userId)
  const next = nextOccurrence(rec.rrule)
  const { data, error } = await supabase
    .from('recurrences')
    .insert({
      rrule: rec.rrule,
      anchor_date: rec.anchor_date ?? todayEastern(),
      regenerate_on_complete: rec.regenerate_on_complete ?? true,
      next_occurrence: rec.next_occurrence ?? (next ? next.toISOString() : null),
      user_id: owner,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as Recurrence
}

export async function updateRecurrence(
  supabase: SupabaseClient,
  id: string,
  patch: Partial<Pick<Recurrence, 'regenerate_on_complete' | 'active'>>
): Promise<void> {
  const { error } = await supabase.from('recurrences').update(patch).eq('id', id)
  if (error) throw error
}
