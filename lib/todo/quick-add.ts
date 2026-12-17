import { endOfToday, parseTodoInput, type ParsedTodo } from '@/lib/todo/parse'
import { endOfDayIn } from '@/lib/todo/dates'
import type { AddTaskInput } from '@/lib/todo/store'
import type { TodoList, ViewId } from '@/types/todo'

// Date-ish phrasing the local parser does not handle; only these go to the model.
const DATE_HINT = /\b(end of|quarter|fortnight|christmas|thanksgiving|new year|easter|halloween|birthday|\d{1,2}(st|nd|rd|th))\b/i

// A task added while looking at a day view belongs to that view.
export function defaultDue(view: ViewId, now: Date = new Date()): string | null {
  if (view === 'today') return endOfToday(now).toISOString()
  if (view === 'upcoming') return endOfDayIn(1, now)
  return null
}

export function findProject(lists: TodoList[], name: string | null): TodoList | undefined {
  if (!name) return undefined
  const wanted = name.toLowerCase()
  return (
    lists.find(l => l.name.toLowerCase() === wanted) ??
    lists.find(l => l.name.toLowerCase().replace(/\s+/g, '-') === wanted) ??
    lists.find(l => l.name.toLowerCase().split(/\s+/)[0] === wanted)
  )
}

async function aiParse(text: string, lists: TodoList[], local: ParsedTodo): Promise<ParsedTodo> {
  try {
    const res = await fetch('/api/todo/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, projects: lists.map(l => l.name) }),
    })
    if (!res.ok) return local
    const ai = await res.json()
    return {
      title: ai.title || local.title,
      dueAt: ai.due_at ?? local.dueAt,
      priority: ai.priority || local.priority,
      project: ai.project ?? local.project,
      tags: ai.tags?.length ? ai.tags : local.tags,
      hadDateToken: !!ai.due_at,
      rrule: local.rrule,
    }
  } catch {
    return local
  }
}

// What the composer's chips set; each beats whatever the text says.
export interface AddOverrides {
  due_at?: string | null
  list_id?: string | null
  priority?: number
}

// Turns one line of quick-add text into a task for the current view: parsed
// date, priority, @project and #tags, with the view supplying the project (in
// a project view) or a due-today default (in Today).
export async function resolveQuickAdd(
  raw: string,
  ctx: { lists: TodoList[]; view: ViewId; overrides?: AddOverrides }
): Promise<AddTaskInput | null> {
  const text = raw.trim()
  if (!text) return null

  let parsed = parseTodoInput(text)
  if (!parsed.hadDateToken && DATE_HINT.test(text)) parsed = await aiParse(text, ctx.lists, parsed)

  const project =
    findProject(ctx.lists, parsed.project) ?? ctx.lists.find(l => l.id === ctx.view)
  const structured = parsed.hadDateToken || !!parsed.project || parsed.tags.length > 0

  const o = ctx.overrides ?? {}
  return {
    title: parsed.title,
    due_at: o.due_at !== undefined ? o.due_at : parsed.dueAt ?? defaultDue(ctx.view),
    list_id: o.list_id !== undefined ? o.list_id : project?.id ?? null,
    priority: o.priority ?? parsed.priority,
    rrule: parsed.rrule,
    source: structured ? 'quick_add' : 'manual',
    tagNames: parsed.tags,
  }
}
