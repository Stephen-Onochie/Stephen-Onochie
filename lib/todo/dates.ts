import { SITE_TIMEZONE, addDaysToDateStr, easternDateStr, easternMidnight, easternWeekday } from '@/lib/dates'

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

/** "3:00 PM", or null for a date-only task. */
export function timeLabel(iso: string): string | null {
  const d = new Date(iso)
  return isEndOfDay(d) ? null : TIME_FMT.format(d)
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

/** Date-only due time (23:59 Eastern) `n` days from today. */
export function endOfDayIn(n: number, now: Date = new Date()): string {
  return endOfDayOn(addDaysToDateStr(easternDateStr(now), n))
}

export function endOfDayOn(dateStr: string): string {
  return new Date(easternMidnight(addDaysToDateStr(dateStr, 1)).getTime() - 60_000).toISOString()
}

/** Due before today began: late by at least a day, not just by a few hours. */
export function isFromEarlierDay(iso: string, now: Date = new Date()): boolean {
  return easternDateStr(new Date(iso)) < easternDateStr(now)
}

/** Moves a due time to another day, keeping its time of day when it has one. */
export function moveToDay(iso: string | null, dateStr: string): string {
  if (!iso || isEndOfDay(new Date(iso))) return endOfDayOn(dateStr)
  const time = toFloating(new Date(iso)).toISOString().slice(11, 16)
  return easternInputToIso(`${dateStr}T${time}`) ?? endOfDayOn(dateStr)
}

/** Splits a due time into the values of a date input and a time input. */
export function dueParts(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: '', time: '' }
  const d = new Date(iso)
  return {
    date: easternDateStr(d),
    time: isEndOfDay(d) ? '' : toFloating(d).toISOString().slice(11, 16),
  }
}

export function dueFromParts(date: string, time: string): string | null {
  if (!date) return null
  return time ? easternInputToIso(`${date}T${time}`) : endOfDayOn(date)
}

export interface DayChoice {
  id: string
  label: string
  hint: string
  date: string
}

/** The one-tap days offered everywhere a task is scheduled. */
export function dayChoices(now: Date = new Date()): DayChoice[] {
  const today = easternDateStr(now)
  const dow = easternWeekday(now)
  const hint = (date: string) => WEEKDAY_FMT.format(new Date(endOfDayOn(date)))
  const toSaturday = (6 - dow + 7) % 7
  const toMonday = (1 - dow + 7) % 7 || 7
  const all = [
    { id: 'today', label: 'Today', n: 0 },
    { id: 'tomorrow', label: 'Tomorrow', n: 1 },
    { id: 'weekend', label: 'This weekend', n: toSaturday },
    { id: 'next-week', label: 'Next week', n: toMonday },
  ]
  return all
    .filter(c => c.id !== 'weekend' || c.n > 1)
    .filter(c => c.id !== 'next-week' || c.n > 1)
    .map(c => ({ id: c.id, label: c.label, date: addDaysToDateStr(today, c.n), hint: hint(addDaysToDateStr(today, c.n)) }))
}

/** "Tomorrow", "Saturday", "Mon, Jan 4" for a day heading. */
export function dayHeading(dateStr: string, now: Date = new Date()): string {
  const today = easternDateStr(now)
  if (dateStr === today) return 'Today'
  if (dateStr === addDaysToDateStr(today, 1)) return 'Tomorrow'
  if (dateStr === addDaysToDateStr(today, -1)) return 'Yesterday'
  const at = new Date(endOfDayOn(dateStr))
  const near = dateStr > today && dateStr <= addDaysToDateStr(today, 6)
  return new Intl.DateTimeFormat('en-US', {
    timeZone: SITE_TIMEZONE,
    ...(near ? { weekday: 'long' } : { weekday: 'short', month: 'short', day: 'numeric' }),
  }).format(at)
}
