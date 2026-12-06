import { RRule } from 'rrule'
import { easternOffsetMs } from '@/lib/todo/dates'

// Pure, isomorphic recurrence math shared by every complete path. No I/O.

// Friendly presets the UI offers; each maps to a plain RRULE string.
export const RECURRENCE_PRESETS: { id: string; label: string; rrule: string }[] = [
  { id: 'daily', label: 'Every day', rrule: 'FREQ=DAILY' },
  { id: 'weekdays', label: 'Weekdays', rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' },
  { id: 'weekly', label: 'Every week', rrule: 'FREQ=WEEKLY' },
  { id: 'biweekly', label: 'Every 2 weeks', rrule: 'FREQ=WEEKLY;INTERVAL=2' },
  { id: 'monthly', label: 'Every month', rrule: 'FREQ=MONTHLY' },
]

function bare(rule: string): string {
  return rule.trim().replace(/^rrule:/i, '')
}

// rrule works on "floating" times it reads through the UTC getters. Feeding it
// real instants makes BYDAY use the UTC weekday, which is already tomorrow on an
// Eastern evening, so instants are shifted to Eastern wall-clock time on the
// way in and back on the way out.
function toFloating(d: Date): Date {
  return new Date(d.getTime() + easternOffsetMs(d))
}
function fromFloating(f: Date): Date {
  const guess = new Date(f.getTime() - easternOffsetMs(f))
  return new Date(f.getTime() - easternOffsetMs(guess))
}

// Next occurrence strictly after `after`. A rule without its own DTSTART is
// anchored at `anchor`, which fixes the time of day (and weekday / day of month
// for rules that inherit them). Null when the series is over or unparseable.
export function nextOccurrence(rule: string, after: Date = new Date(), anchor: Date = after): Date | null {
  try {
    const opts = RRule.parseString(bare(rule))
    if (!opts.dtstart) opts.dtstart = toFloating(anchor)
    const next = new RRule(opts).after(toFloating(after), false)
    return next ? fromFloating(next) : null
  } catch {
    return null
  }
}

// Due time of the occurrence that replaces one being completed now. The series
// keeps the completed task's time of day, and never lands in the past: finishing
// a daily task three days late schedules tomorrow's, not one already overdue.
export function nextDueAfterCompletion(
  rule: string,
  dueAt: string | null,
  now: Date = new Date()
): Date | null {
  const due = dueAt ? new Date(dueAt) : now
  return nextOccurrence(rule, due > now ? due : now, due)
}

// Human label for a stored rule, best-effort.
export function describeRecurrence(rule: string): string {
  const preset = RECURRENCE_PRESETS.find(p => p.rrule === bare(rule))
  if (preset) return preset.label
  try {
    return RRule.fromString(bare(rule)).toText()
  } catch {
    return 'Repeats'
  }
}
