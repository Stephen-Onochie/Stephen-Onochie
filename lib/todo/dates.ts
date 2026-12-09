import { SITE_TIMEZONE, addDaysToDateStr, easternDateStr, easternMidnight } from '@/lib/dates'

// Day-level questions about a task's due instant, answered in the site's
// Eastern day so the browser, the MCP server and the crons all agree.

const TIME_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: SITE_TIMEZONE,
  hour: 'numeric',
  minute: '2-digit',
})
const WEEKDAY_FMT = new Intl.DateTimeFormat('en-US', { timeZone: SITE_TIMEZONE, weekday: 'short' })
const MONTH_DAY_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: SITE_TIMEZONE,
  month: 'short',
  day: 'numeric',
})
const HM_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: SITE_TIMEZONE,
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
})
const OFFSET_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: SITE_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
})

export function isDueToday(iso: string, now: Date = new Date()): boolean {
  return easternDateStr(new Date(iso)) === easternDateStr(now)
}

export function isOverdue(iso: string, now: Date = new Date()): boolean {
  return new Date(iso).getTime() < now.getTime()
}

/** [start, end) instants of the Eastern day containing `now`. */
export function easternDayBounds(now: Date = new Date()): { start: Date; end: Date } {
  const today = easternDateStr(now)
  return { start: easternMidnight(today), end: easternMidnight(addDaysToDateStr(today, 1)) }
}

// A due time of 23:59 is how a date-only "today" is stored: due that day, not
// overdue until the day is over. It reads as the day alone.
export function isEndOfDay(d: Date): boolean {
  return HM_FMT.format(d) === '23:59'
}

/** "Today 3:00 PM", "Tomorrow", "Fri 9:00 AM", "Dec 12 9:00 AM". */
export function formatDue(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  const day = easternDateStr(d)
  const today = easternDateStr(now)
  const time = isEndOfDay(d) ? '' : ` ${TIME_FMT.format(d)}`

  if (day === today) return `Today${time}`
  if (day === addDaysToDateStr(today, 1)) return `Tomorrow${time}`
  if (day === addDaysToDateStr(today, -1)) return `Yesterday${time}`
  if (day > today && day < addDaysToDateStr(today, 7)) return `${WEEKDAY_FMT.format(d)}${time}`
  return `${MONTH_DAY_FMT.format(d)}${time}`
}

/** Milliseconds Eastern wall-clock time is ahead of UTC at `d` (negative). */
export function easternOffsetMs(d: Date): number {
  const p = Object.fromEntries(OFFSET_FMT.formatToParts(d).map(x => [x.type, Number(x.value)]))
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return wall - Math.floor(d.getTime() / 1000) * 1000
}

/** "2026-12-06T14:05:00-05:00": now as an Eastern timestamp, for model prompts. */
export function easternIsoNow(now: Date = new Date()): string {
  const offset = easternOffsetMs(now)
  const wall = new Date(now.getTime() + offset).toISOString().slice(0, 19)
  const sign = offset < 0 ? '-' : '+'
  const abs = Math.abs(offset) / 60000
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return `${wall}${sign}${pad(abs / 60)}:${pad(abs % 60)}`
}

// "Floating" dates carry Eastern wall-clock time in their UTC fields. They let
// date arithmetic (the quick-add parser, RRULE expansion, the due-date input)
// run on Eastern time whatever zone the device or server is in.
export function toFloating(d: Date): Date {
  return new Date(d.getTime() + easternOffsetMs(d))
}

export function fromFloating(f: Date): Date {
  const guess = new Date(f.getTime() - easternOffsetMs(f))
  return new Date(f.getTime() - easternOffsetMs(guess))
}

/** Value for <input type="datetime-local"> showing `iso` in Eastern time. */
export function isoToEasternInput(iso: string | null): string {
  return iso ? toFloating(new Date(iso)).toISOString().slice(0, 16) : ''
}

/** The instant an Eastern datetime-local value names. */
export function easternInputToIso(value: string): string | null {
  if (!value) return null
  const f = new Date(`${value.length === 16 ? `${value}:00` : value}Z`)
  return Number.isNaN(f.getTime()) ? null : fromFloating(f).toISOString()
}
