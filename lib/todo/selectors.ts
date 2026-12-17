import type { Todo, ViewId } from '@/types/todo'
import { easternDateStr } from '@/lib/dates'
import { dayHeading, isDueToday, isFromEarlierDay, isOverdue } from '@/lib/todo/dates'

// The one definition of what each view shows and how tasks are ordered and
// counted. Every Todo surface (the module page, the dashboard widget, both
// Native Clock views) reads through these, so they cannot disagree.

// Position ascending; a task that has none yet sorts first, newest first.
export function compareTasks(a: Todo, b: Todo): number {
  const pa = a.position ?? -Infinity
  const pb = b.position ?? -Infinity
  if (pa !== pb) return pa < pb ? -1 : 1
  return b.created_at.localeCompare(a.created_at)
}

export function sortTasks(todos: Todo[]): Todo[] {
  return [...todos].sort(compareTasks)
}

// Today: due today, or still open and overdue, or finished today.
// Upcoming: dated after today. Inbox: captured but not sorted, so no project and
// no date. All: every task. Done: every finished one. A project: its tasks.
export function matchesView(t: Todo, view: ViewId, now: Date = new Date()): boolean {
  if (view === 'all') return true
  if (view === 'done') return t.completed
  if (view === 'inbox') return !t.list_id && !t.due_at
  if (view === 'upcoming') return !!t.due_at && !isDueToday(t.due_at, now) && !isOverdue(t.due_at, now)
  if (view === 'today') {
    if (t.completed) {
      return (
        (!!t.completed_at && isDueToday(t.completed_at, now)) ||
        (!!t.due_at && isDueToday(t.due_at, now))
      )
    }
    return !!t.due_at && (isDueToday(t.due_at, now) || isOverdue(t.due_at, now))
  }
  return t.list_id === view
}

export interface ViewSelection {
  pinned: Todo[]
  active: Todo[]
  done: Todo[]
}

export function selectView(
  todos: Todo[],
  opts: {
    view: ViewId
    tagId?: string | null
    taskTagMap?: Record<string, string[]>
    now?: Date
  }
): ViewSelection {
  const now = opts.now ?? new Date()
  const pinned: Todo[] = []
  const active: Todo[] = []
  const done: Todo[] = []
  for (const t of sortTasks(todos)) {
    if (t.parent_task_id) continue
    if (!matchesView(t, opts.view, now)) continue
    if (opts.tagId && !(opts.taskTagMap?.[t.id] ?? []).includes(opts.tagId)) continue
    if (t.completed) done.push(t)
    else if (t.pinned) pinned.push(t)
    else active.push(t)
  }
  done.sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
  return { pinned, active, done }
}

export interface TaskGroup {
  id: string
  label: string | null
  tasks: Todo[]
  // Drag order only means something where the list is in manual order.
  sortable: boolean
}

function byDue(a: Todo, b: Todo): number {
  return (a.due_at ?? '').localeCompare(b.due_at ?? '') || compareTasks(a, b)
}

function groupByDay(tasks: Todo[], dayOf: (t: Todo) => string, now: Date): TaskGroup[] {
  const groups = new Map<string, Todo[]>()
  for (const t of tasks) {
    const day = dayOf(t)
    const g = groups.get(day)
    if (g) g.push(t)
    else groups.set(day, [t])
  }
  return Array.from(groups, ([day, list]) => ({
    id: day,
    label: dayHeading(day, now),
    tasks: list,
    sortable: false,
  }))
}

// The sections a view is drawn in, open tasks only (except Done), empty
// sections left out.
export function groupView(
  selection: ViewSelection,
  view: ViewId,
  now: Date = new Date()
): TaskGroup[] {
  const open = [...selection.pinned, ...selection.active]
  if (view === 'done') {
    return groupByDay(selection.done.filter(t => t.completed_at), t => easternDateStr(new Date(t.completed_at!)), now)
  }
  if (view === 'upcoming') {
    return groupByDay([...open].sort(byDue), t => easternDateStr(new Date(t.due_at!)), now)
  }
  const late = open.filter(t => t.due_at && isFromEarlierDay(t.due_at, now)).sort(byDue)
  const groups: TaskGroup[] = []
  if (view === 'today' || view === 'all') {
    groups.push({ id: 'overdue', label: 'Overdue', tasks: late, sortable: false })
  }
  if (view === 'today') {
    const rest = open.filter(t => !late.includes(t))
    groups.push({ id: 'today', label: late.length ? 'Today' : null, tasks: rest, sortable: true })
  } else if (view === 'all') {
    const of = (v: ViewId) => open.filter(t => !late.includes(t) && matchesView(t, v, now))
    const undated = open.filter(t => !t.due_at)
    groups.push(
      { id: 'today', label: 'Today', tasks: of('today'), sortable: true },
      { id: 'upcoming', label: 'Upcoming', tasks: of('upcoming').sort(byDue), sortable: false },
      { id: 'undated', label: 'No date', tasks: undated, sortable: true }
    )
  } else {
    groups.push({ id: 'open', label: null, tasks: open, sortable: true })
  }
  return groups.filter(g => g.tasks.length > 0)
}

// Subtasks keyed by parent, oldest first.
export function childrenByParent(todos: Todo[]): Map<string, Todo[]> {
  const map = new Map<string, Todo[]>()
  for (const t of todos) {
    if (!t.parent_task_id) continue
    const kids = map.get(t.parent_task_id)
    if (kids) kids.push(t)
    else map.set(t.parent_task_id, [t])
  }
  map.forEach(kids => kids.sort((a, b) => a.created_at.localeCompare(b.created_at)))
  return map
}

// Open top-level tasks per view, for the tab badges.
export function viewCounts(
  todos: Todo[],
  now: Date = new Date()
): { today: number; upcoming: number; inbox: number; all: number; byList: Record<string, number> } {
  const counts = { today: 0, upcoming: 0, inbox: 0, all: 0, byList: {} as Record<string, number> }
  for (const t of todos) {
    if (t.completed || t.parent_task_id) continue
    counts.all++
    if (matchesView(t, 'today', now)) counts.today++
    else if (matchesView(t, 'upcoming', now)) counts.upcoming++
    else if (matchesView(t, 'inbox', now)) counts.inbox++
    if (t.list_id) counts.byList[t.list_id] = (counts.byList[t.list_id] ?? 0) + 1
  }
  return counts
}

// What is left overall against what was finished today.
export function dayProgress(
  todos: Todo[],
  now: Date = new Date()
): { remaining: number; doneToday: number; pct: number } {
  let remaining = 0
  let doneToday = 0
  for (const t of todos) {
    if (t.parent_task_id) continue
    if (!t.completed) remaining++
    else if (t.completed_at && isDueToday(t.completed_at, now)) doneToday++
  }
  const total = remaining + doneToday
  return { remaining, doneToday, pct: total ? Math.round((doneToday / total) * 100) : 0 }
}

// The open tasks a compact surface should lead with: pinned, then due today or
// overdue by due time, then everything else in list order.
export function outstanding(todos: Todo[], now: Date = new Date()): Todo[] {
  const open = sortTasks(todos).filter(t => !t.completed && !t.parent_task_id)
  const rank = (t: Todo) => (t.pinned ? 0 : matchesView(t, 'today', now) ? 1 : 2)
  return open
    .map((t, i) => ({ t, i }))
    .sort((a, b) => {
      const r = rank(a.t) - rank(b.t)
      if (r) return r
      if (rank(a.t) === 1) return (a.t.due_at ?? '').localeCompare(b.t.due_at ?? '')
      return a.i - b.i
    })
    .map(x => x.t)
}

// Position for a task dropped onto `overId` in an ordered list. Tasks without a
// position are treated as evenly spaced at their index, and the result always
// lands strictly between the new neighbours.
export function positionForMove(ordered: Todo[], movedId: string, overId: string): number | null {
  const from = ordered.findIndex(t => t.id === movedId)
  const to = ordered.findIndex(t => t.id === overId)
  if (from < 0 || to < 0 || from === to) return null
  const next = [...ordered]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  const before = to > 0 ? next[to - 1].position : null
  const after = to < next.length - 1 ? next[to + 1].position : null
  if (before != null && after != null) return (before + after) / 2
  if (before != null) return before + 1
  if (after != null) return after - 1
  return 0
}

// Top of the list for a new task.
export function topPosition(todos: Todo[]): number {
  let min = Infinity
  for (const t of todos) if (t.position != null && t.position < min) min = t.position
  return (Number.isFinite(min) ? min : 1) - 1
}
