// Natural-language parser for the quick-add bar. Pulls a due date/time,
// priority, project and tags out of free text and returns the cleaned title.
// No AI dependency. Dates are read on the Eastern clock: "5pm" means 5pm
// Eastern wherever the device is.

import { fromFloating, toFloating } from '@/lib/todo/dates'

export interface ParsedTodo {
  title: string
  dueAt: string | null // ISO string, or null if no date found
  priority: number // 0 = none, 1..3
  project: string | null // project/list name from @mention (case-insensitive)
  tags: string[] // tag names from #hashtags
  hadDateToken: boolean // true if a date/time token was recognized
  rrule: string | null // "every monday", "every 2 weeks"
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_RE =
  /\b(?:on\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/i
const NUMERIC_DATE_RE = /\b(?:on\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b/

// A day without a time is stored as that day's 23:59: not overdue until the day
// is over, shown as the day alone (formatDue), and never pinged by reminders.
export const END_OF_DAY = { hours: 23, minutes: 59 }

function atTime(base: Date, hours: number, minutes: number): Date {
  const d = new Date(base)
  d.setHours(hours, minutes, 0, 0)
  return d
}

function addDays(base: Date, n: number): Date {
  const d = new Date(base)
  d.setDate(d.getDate() + n)
  return d
}

function startOfDay(d: Date): Date {
  return atTime(d, 0, 0)
}

// The parsing below does plain local-time arithmetic. It runs on a clock whose
// local fields hold Eastern wall time, and results are converted back.
function easternClock(now: Date): Date {
  const f = toFloating(now)
  return new Date(
    f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate(),
    f.getUTCHours(), f.getUTCMinutes(), f.getUTCSeconds()
  )
}
function fromEasternClock(d: Date): Date {
  return fromFloating(
    new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()))
  )
}

export function endOfToday(now: Date = new Date()): Date {
  return fromEasternClock(atTime(easternClock(now), END_OF_DAY.hours, END_OF_DAY.minutes))
}

// A month/day with no year means its next occurrence.
function monthDay(now: Date, month: number, day: number, year?: number): Date | null {
  const d = new Date(year ?? now.getFullYear(), month, day)
  if (d.getMonth() !== month || d.getDate() !== day) return null
  if (year === undefined && d < startOfDay(now)) d.setFullYear(d.getFullYear() + 1)
  return d
}

// Parse a clock time like "3pm", "9:30am", "15:00", "at 8", "noon".
function extractTime(text: string): { hours: number; minutes: number; matched: string } | null {
  const word = text.match(/\b(?:at\s+)?(noon|midnight)\b/i)
  if (word) {
    return { hours: word[1].toLowerCase() === 'noon' ? 12 : 0, minutes: 0, matched: word[0] }
  }

  const re = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const meridiem = m[3]?.toLowerCase()
    let hours = parseInt(m[1], 10)
    const minutes = m[2] ? parseInt(m[2], 10) : 0

    // Require a meridiem, a colon, or a leading "at" to count as a time, so
    // bare numbers like "buy 2 eggs" are left in the title.
    if (!meridiem && !m[2] && !/^at\s/i.test(m[0])) continue
    if (hours > 23 || minutes > 59) continue
    if (meridiem && (hours < 1 || hours > 12)) continue

    if (meridiem === 'pm' && hours < 12) hours += 12
    if (meridiem === 'am' && hours === 12) hours = 0

    return { hours, minutes, matched: m[0] }
  }
  return null
}

interface DayMatch {
  date: Date
  matched: string
  // The matched phrase already fixes a clock time ("tonight", "in 3 hours").
  timed?: boolean
}

function extractDay(text: string, now: Date): DayMatch | null {
  let m: RegExpMatchArray | null

  if ((m = text.match(/\bday after tomorrow\b/i))) return { date: addDays(now, 2), matched: m[0] }
  if ((m = text.match(/\b(?:tomorrow|tmrw|tmr|tmw)\b/i))) return { date: addDays(now, 1), matched: m[0] }
  if ((m = text.match(/\btonight\b/i))) return { date: atTime(now, 20, 0), matched: m[0], timed: true }
  if ((m = text.match(/\b(?:eod|end of (?:the )?day)\b/i))) {
    return { date: atTime(now, 17, 0), matched: m[0], timed: true }
  }
  if ((m = text.match(/\btoday\b/i))) return { date: new Date(now), matched: m[0] }
  if ((m = text.match(/\bnext week\b/i))) return { date: addDays(now, 7), matched: m[0] }
  if ((m = text.match(/\bnext month\b/i))) {
    const d = new Date(now)
    d.setMonth(d.getMonth() + 1)
    return { date: d, matched: m[0] }
  }
  if ((m = text.match(/\b(?:this\s+)?weekend\b/i))) {
    const diff = (6 - now.getDay() + 7) % 7
    return { date: addDays(now, diff), matched: m[0] }
  }

  if ((m = text.match(/\bin\s+(\d+)\s+(minute|min|hour|hr|day|week|month)s?\b/i))) {
    const n = parseInt(m[1], 10)
    const unit = m[2].toLowerCase()
    const d = new Date(now)
    if (unit.startsWith('min')) d.setMinutes(d.getMinutes() + n)
    else if (unit === 'hour' || unit === 'hr') d.setHours(d.getHours() + n)
    else if (unit === 'day') d.setDate(d.getDate() + n)
    else if (unit === 'week') d.setDate(d.getDate() + n * 7)
    else d.setMonth(d.getMonth() + n)
    return { date: d, matched: m[0], timed: unit.startsWith('min') || unit === 'hour' || unit === 'hr' }
  }

  if ((m = text.match(MONTH_RE))) {
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase())
    const date = monthDay(now, month, parseInt(m[2], 10), m[3] ? parseInt(m[3], 10) : undefined)
    if (date) return { date, matched: m[0] }
  }

  if ((m = text.match(NUMERIC_DATE_RE))) {
    let year = m[3] ? parseInt(m[3], 10) : undefined
    if (year !== undefined && year < 100) year += 2000
    const date = monthDay(now, parseInt(m[1], 10) - 1, parseInt(m[2], 10), year)
    if (date) return { date, matched: m[0] }
  }

  // Weekday names. Bare "friday" is the coming one; "next friday" is the one
  // in the week after that.
  for (let i = 0; i < WEEKDAYS.length; i++) {
    // Short names double as words ("sat", "sun", "wed"), so they only count after
    // a lead-in, before a time, or as the last word.
    const short = `${WEEKDAYS[i].slice(0, 3)}(?:s|rs|r|nes)?`
    m =
      text.match(new RegExp(`\\b(?:(?:on|by|this)\\s+)?(next\\s+)?${WEEKDAYS[i]}\\b`, 'i')) ??
      text.match(new RegExp(`\\b(?:on|by|this)\\s+(next\\s+)?${short}\\b`, 'i')) ??
      text.match(new RegExp(`\\b(next\\s+)${short}\\b`, 'i')) ??
      text.match(new RegExp(`\\s()${short}(?=\\s*$|\\s+(?:at\\s+)?\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)\\b|\\s+at\\s+\\d)`, 'i'))
    if (!m) continue
    const diff = (i - now.getDay() + 7) % 7 || 7
    return { date: addDays(now, m[1] && diff < 7 ? diff + 7 : diff), matched: m[0] }
  }

  return null
}

interface RepeatMatch {
  rrule: string
  matched: string
  days?: number[]
}

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const DAY_NAME = '(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*'
const DAY_LIST_RE = new RegExp(`\\bevery\\s+(${DAY_NAME}(?:\\s*(?:,|and|&|\\s)\\s*${DAY_NAME})*)\\b`, 'i')
const DAY_WORD_RE = /^(sun|mon|tue|wed|thu|fri|sat)(day|s|sday|nesday|rs|rsday|r|urday|days|sdays|nesdays|rsdays|urdays)?$/i

// "every day", "every weekday", "every mon, wed and fri", "every 2 weeks".
// Needs the word "every", so "daily standup notes" stays a title.
function extractRepeat(text: string): RepeatMatch | null {
  let m: RegExpMatchArray | null
  if ((m = text.match(/\bevery\s*day\b/i))) return { rrule: 'FREQ=DAILY', matched: m[0] }
  if ((m = text.match(/\bevery\s+week\s*days?\b/i))) {
    return { rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', matched: m[0], days: [1, 2, 3, 4, 5] }
  }
  if ((m = text.match(/\bevery\s+(?:(other)\s+|(\d{1,2})\s+)?(day|week|month)s?\b/i))) {
    const n = m[1] ? 2 : m[2] ? Math.max(1, parseInt(m[2], 10)) : 1
    const freq = { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY' }[m[3].toLowerCase() as 'day' | 'week' | 'month']
    return { rrule: `FREQ=${freq}${n > 1 ? `;INTERVAL=${n}` : ''}`, matched: m[0] }
  }
  if ((m = text.match(DAY_LIST_RE))) {
    const words = m[1].split(/\s*(?:,|&|\band\b|\s)\s*/i).filter(Boolean)
    if (!words.every(w => DAY_WORD_RE.test(w))) return null
    const days = Array.from(
      new Set(words.map(w => WEEKDAYS.findIndex(d => d.startsWith(w.slice(0, 3).toLowerCase()))))
    ).sort()
    return { rrule: `FREQ=WEEKLY;BYDAY=${days.map(d => BYDAY[d]).join(',')}`, matched: m[0], days }
  }
  return null
}

// A repeating task with no date of its own starts today, or on the first of its
// weekdays from today on.
function firstDay(repeat: RepeatMatch, now: Date, time: { hours: number; minutes: number } | null): DayMatch {
  // "every day 7am" typed in the afternoon starts tomorrow, not already late.
  let offset = time && atTime(now, time.hours, time.minutes) <= now ? 1 : 0
  while (repeat.days && !repeat.days.includes((now.getDay() + offset) % 7)) offset++
  return { date: addDays(now, offset), matched: '' }
}

// Several pasted lines become several tasks, without their bullets.
export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map(l => l.replace(/^\s*(?:[-*•]\s+|\d{1,2}[.)]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim())
    .filter(Boolean)
}

export function parseTodoInput(input: string, realNow: Date = new Date()): ParsedTodo {
  const now = easternClock(realNow)
  let remaining = ` ${input.trim()} `

  let priority = 0
  const tags: string[] = []
  let project: string | null = null

  remaining = remaining.replace(/\B!p([1-3])\b/gi, (_m, n) => {
    priority = parseInt(n, 10)
    return ' '
  })
  remaining = remaining.replace(/\B#([\w-]+)/g, (_m, name) => {
    tags.push(name)
    return ' '
  })
  remaining = remaining.replace(/\B@([\w-]+)/g, (_m, name) => {
    if (!project) project = name
    return ' '
  })

  const repeat = extractRepeat(remaining)
  if (repeat) remaining = remaining.replace(repeat.matched, ' ')

  const day = extractDay(remaining, now) ?? (repeat ? firstDay(repeat, now, extractTime(remaining)) : null)
  if (day?.matched) remaining = remaining.replace(day.matched, ' ')

  const time = extractTime(remaining)
  if (time) remaining = remaining.replace(time.matched, ' ')

  let date: Date | null = null
  if (day && time) {
    date = atTime(day.date, time.hours, time.minutes)
  } else if (day) {
    date = day.timed ? day.date : atTime(day.date, END_OF_DAY.hours, END_OF_DAY.minutes)
  } else if (time) {
    // A bare time means its next occurrence: "3pm" said at 4pm is tomorrow.
    date = atTime(now, time.hours, time.minutes)
    if (date <= now) date = addDays(date, 1)
  }

  const title = remaining.replace(/\s+/g, ' ').trim()

  return {
    title: title || input.trim(),
    dueAt: date ? fromEasternClock(date).toISOString() : null,
    priority,
    project,
    tags,
    hadDateToken: date !== null,
    rrule: repeat?.rrule ?? null,
  }
}
