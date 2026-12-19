import { addDaysToDateStr, easternDateStr } from '@/lib/dates'
import type { StudyAssignment } from '@/types/study'

// Only the fields that decide when something is due, so the Agenda can pass
// the slim rows it reads.
export type Timing = Pick<StudyAssignment, 'status' | 'opens_at' | 'due_at' | 'target_date' | 'sort'>

export const isOpen = (a: Pick<StudyAssignment, 'status'>) => a.status === 'todo' || a.status === 'in_progress'

// The day an assignment should show up: the day you meant to do it, else the
// day it is due.
export function workDay(a: Pick<StudyAssignment, 'target_date' | 'due_at'>): string | null {
  return a.target_date ?? (a.due_at ? easternDateStr(new Date(a.due_at)) : null)
}

export function hasClosed(a: Pick<StudyAssignment, 'due_at'>, now: Date = new Date()): boolean {
  return !!a.due_at && new Date(a.due_at).getTime() < now.getTime()
}

export function notOpenYet(a: Pick<StudyAssignment, 'opens_at'>, now: Date = new Date()): boolean {
  return !!a.opens_at && new Date(a.opens_at).getTime() > now.getTime()
}

// Open work whose day has come (or has passed) and whose deadline has not,
// plus anything closing within `graceDays` even if planned for later.
export function dueSoon<T extends Timing>(assignments: T[], now: Date = new Date(), graceDays = 2): T[] {
  const today = easternDateStr(now)
  const horizon = addDaysToDateStr(today, graceDays)
  return assignments
    .filter(a => isOpen(a) && !hasClosed(a, now))
    .filter(a => {
      const day = workDay(a)
      const dueDay = a.due_at ? easternDateStr(new Date(a.due_at)) : null
      return (day !== null && day <= today) || (dueDay !== null && dueDay <= horizon)
    })
    .sort(byDeadline)
}

export function byDeadline(a: Timing, b: Timing): number {
  const da = a.due_at ?? '9999'
  const db = b.due_at ?? '9999'
  return da.localeCompare(db) || (a.target_date ?? '').localeCompare(b.target_date ?? '') || a.sort - b.sort
}

const DATE_TIME = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

export function formatWhen(iso: string): string {
  return DATE_TIME.format(new Date(iso)).replace(/:00 /, ' ').replace(' AM', 'am').replace(' PM', 'pm')
}
