export type ModuleLink = 'reading' | 'fitness' | 'finance'

export interface TodoList {
  id: string
  user_id: string
  name: string
  emoji: string
  color: string
  icon: string | null
  module_link: ModuleLink | null
  sort_order: number
  created_at: string
}

export type TodoSource = 'manual' | 'quick_add' | 'mcp' | 'auto'

export interface Todo {
  id: string
  user_id: string
  list_id: string | null
  title: string
  notes: string | null
  due_at: string | null
  completed: boolean
  completed_at: string | null
  priority: number // 0=none, 1=P1, 2=P2, 3=P3
  pinned: boolean
  position: number | null
  parent_task_id: string | null
  recurrence_id: string | null
  spawned_from?: string | null
  // In-site path of the record this task was made from, e.g. /apps/bubbles.
  link?: string | null
  source: TodoSource
  triage_suggestion: TriageSuggestion | null
  created_at: string
  updated_at?: string
}

export interface TriageSuggestion {
  project_id?: string | null
  priority?: number | null
  due_at?: string | null
}

export interface TodoInsert {
  id?: string
  list_id?: string | null
  title: string
  notes?: string | null
  due_at?: string | null
  priority?: number
  pinned?: boolean
  position?: number | null
  parent_task_id?: string | null
  recurrence_id?: string | null
  source?: TodoSource
  link?: string | null
}

export interface Tag {
  id: string
  user_id: string
  name: string
  color: string
  created_at: string
}

export interface TaskTag {
  task_id: string
  tag_id: string
  user_id: string
  created_at: string
}

export interface Recurrence {
  id: string
  user_id: string
  rrule: string
  anchor_date: string
  regenerate_on_complete: boolean
  next_occurrence: string | null
  active: boolean
  created_at: string
}

export interface RecurrenceInsert {
  rrule: string
  anchor_date?: string
  regenerate_on_complete?: boolean
  next_occurrence?: string | null
}

// Smart views are defined in lib/todo/selectors.ts; any other value is a
// project id.
export type SmartView = 'today' | 'upcoming' | 'inbox' | 'all' | 'done'
export type ViewId = SmartView | (string & {})
