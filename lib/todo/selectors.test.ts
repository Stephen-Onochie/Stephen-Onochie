import { describe, expect, it } from 'vitest'
import {
  childrenByParent,
  dayProgress,
  groupView,
  outstanding,
  positionForMove,
  selectView,
  sortTasks,
  topPosition,
  viewCounts,
} from '@/lib/todo/selectors'
import { computeWeeklyReview } from '@/lib/todo/weekly-review'
import type { Recurrence, Todo } from '@/types/todo'

const NOW = new Date(2026, 11, 2, 16, 0, 0)
const iso = (d: number, h = 9) => new Date(2026, 11, d, h).toISOString()

let seq = 0
function task(over: Partial<Todo> = {}): Todo {
  seq++
  return {
    id: `t${seq}`,
    user_id: 'u',
    list_id: null,
    title: `task ${seq}`,
    notes: null,
    due_at: null,
    completed: false,
    completed_at: null,
    priority: 0,
    pinned: false,
    position: seq,
    parent_task_id: null,
    recurrence_id: null,
    source: 'manual',
    triage_suggestion: null,
    created_at: iso(1, seq % 20),
    ...over,
  }
}
const ids = (ts: Todo[]) => ts.map(t => t.id)

describe('selectView', () => {
  const dueToday = task({ id: 'today', due_at: iso(2, 18) })
  const overdue = task({ id: 'overdue', due_at: iso(1) })
  const later = task({ id: 'later', due_at: iso(9), list_id: 'L' })
  const undated = task({ id: 'undated', pinned: true })
  const doneToday = task({ id: 'doneToday', completed: true, completed_at: iso(2, 10) })
  const doneOld = task({ id: 'doneOld', completed: true, completed_at: iso(1, 10), due_at: iso(1) })
  const child = task({ id: 'child', parent_task_id: 'today', due_at: iso(2, 18) })
  const all = [dueToday, overdue, later, undated, doneToday, doneOld, child]

  it('Today holds due-today and overdue open tasks plus what was finished today', () => {
    const v = selectView(all, { view: 'today', now: NOW })
    expect(ids(v.active)).toEqual(['today', 'overdue'])
    expect(ids(v.done)).toEqual(['doneToday'])
    expect(v.pinned).toEqual([])
  })

  it('Inbox holds only open tasks with no project and no date', () => {
    const v = selectView(all, { view: 'inbox', now: NOW })
    expect(ids([...v.pinned, ...v.active])).toEqual(['undated'])
  })

  it('All holds every top-level task, pinned ones first', () => {
    const v = selectView(all, { view: 'all', now: NOW })
    expect(ids(v.pinned)).toEqual(['undated'])
    expect(ids(v.active)).toEqual(['today', 'overdue', 'later'])
    expect(ids(v.done)).toEqual(['doneToday', 'doneOld'])
  })

  it('a project holds its own tasks, and the tag filter narrows them', () => {
    expect(ids(selectView(all, { view: 'L', now: NOW }).active)).toEqual(['later'])
    const v = selectView(all, { view: 'all', now: NOW, tagId: 'g', taskTagMap: { overdue: ['g'] } })
    expect(ids([...v.pinned, ...v.active, ...v.done])).toEqual(['overdue'])
  })

  it('counts open top-level tasks per view', () => {
    expect(viewCounts(all, NOW)).toEqual({ today: 2, upcoming: 1, inbox: 1, all: 4, byList: { L: 1 } })
  })

  it('groups each view into labelled sections without losing a task', () => {
    const shape = (view: string) =>
      groupView(selectView(all, { view, now: NOW }), view, NOW).map(g => [g.label, ids(g.tasks)])
    expect(shape('today')).toEqual([['Overdue', ['overdue']], ['Today', ['today']]])
    expect(shape('upcoming')).toEqual([['Wed, Dec 9', ['later']]])
    expect(shape('done')).toEqual([['Today', ['doneToday']], ['Yesterday', ['doneOld']]])
    expect(shape('all').flatMap(g => g[1]).sort()).toEqual(['later', 'overdue', 'today', 'undated'])
  })

  it('reports progress against what was finished today', () => {
    expect(dayProgress(all, NOW)).toEqual({ remaining: 4, doneToday: 1, pct: 20 })
  })

  it('leads compact surfaces with pinned, then due, then the rest', () => {
    expect(ids(outstanding(all, NOW))).toEqual(['undated', 'overdue', 'today', 'later'])
  })

  it('groups subtasks by parent', () => {
    expect(ids(childrenByParent(all).get('today') ?? [])).toEqual(['child'])
  })
})

describe('ordering', () => {
  const a = task({ id: 'a', position: 1 })
  const b = task({ id: 'b', position: 2 })
  const c = task({ id: 'c', position: 3 })

  it('sorts by position with unpositioned tasks first', () => {
    const fresh = task({ id: 'new', position: null })
    expect(ids(sortTasks([c, a, fresh, b]))).toEqual(['new', 'a', 'b', 'c'])
  })

  it('places a moved task strictly between its new neighbours', () => {
    expect(positionForMove([a, b, c], 'c', 'b')).toBe(1.5)
    expect(positionForMove([a, b, c], 'a', 'b')).toBe(2.5)
    expect(positionForMove([a, b, c], 'c', 'a')).toBe(0)
    expect(positionForMove([a, b, c], 'a', 'c')).toBe(4)
    expect(positionForMove([a, b, c], 'a', 'a')).toBeNull()
  })

  it('a move followed by a sort lands where it was dropped', () => {
    const position = positionForMove([a, b, c], 'c', 'a')!
    expect(ids(sortTasks([a, b, { ...c, position }]))).toEqual(['c', 'a', 'b'])
  })

  it('puts new tasks above everything', () => {
    expect(topPosition([a, b, c])).toBe(0)
    expect(topPosition([task({ position: -4 })])).toBe(-5)
    expect(topPosition([])).toBe(0)
  })
})

describe('computeWeeklyReview', () => {
  it('counts the week, slipped tasks and habit streaks', () => {
    const rec: Recurrence = {
      id: 'r',
      user_id: 'u',
      rrule: 'FREQ=DAILY',
      anchor_date: '2026-11-01',
      regenerate_on_complete: true,
      next_occurrence: iso(3),
      active: true,
      created_at: iso(1),
    }
    const habit = (d: number) =>
      task({ title: 'Read', recurrence_id: 'r', completed: true, completed_at: iso(d, 22) })
    const review = computeWeeklyReview(
      [habit(2), habit(1), habit(30 - 31), task({ due_at: iso(1) }), task({ due_at: iso(9) })],
      [rec],
      NOW
    )
    expect(review.completedCount).toBe(3)
    expect(review.slipped).toHaveLength(1)
    expect(review.upcomingRecurring).toBe(1)
    expect(review.habitStreaks).toEqual([{ title: 'Read', streak: 2 }])
  })
})
