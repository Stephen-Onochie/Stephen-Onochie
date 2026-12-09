import { describe, expect, it } from 'vitest'
import { describeRecurrence, nextDueAfterCompletion, nextOccurrence } from '@/lib/todo/recurrence'

const et = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min)

describe('nextDueAfterCompletion', () => {
  it('steps a daily task to the next day at the same time', () => {
    const due = et(2026, 12, 2, 7, 30)
    expect(nextDueAfterCompletion('FREQ=DAILY', due.toISOString(), et(2026, 12, 2, 8))).toEqual(et(2026, 12, 3, 7, 30))
  })

  it('never schedules in the past when completed late', () => {
    const due = et(2026, 12, 2, 7, 30)
    expect(nextDueAfterCompletion('FREQ=DAILY', due.toISOString(), et(2026, 12, 5, 12))).toEqual(et(2026, 12, 6, 7, 30))
  })

  it('keeps the schedule when completed early', () => {
    const due = et(2026, 12, 4, 9)
    expect(nextDueAfterCompletion('FREQ=WEEKLY', due.toISOString(), et(2026, 12, 2, 9))).toEqual(et(2026, 12, 11, 9))
  })

  it('uses Eastern weekdays for an evening task', () => {
    // Friday 9pm Eastern is already Saturday in UTC; the next weekday is Monday.
    const due = et(2026, 12, 4, 21)
    expect(
      nextDueAfterCompletion('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', due.toISOString(), et(2026, 12, 4, 21, 5))
    ).toEqual(et(2026, 12, 7, 21))
  })

  it('holds the wall-clock time across a DST change', () => {
    const due = et(2027, 3, 13, 9)
    expect(nextDueAfterCompletion('FREQ=DAILY', due.toISOString(), et(2027, 3, 13, 10))).toEqual(et(2027, 3, 14, 9))
  })

  it('anchors an undated task at the completion time', () => {
    const now = et(2026, 12, 2, 16)
    expect(nextDueAfterCompletion('FREQ=MONTHLY', null, now)).toEqual(et(2027, 1, 2, 16))
  })
})

describe('nextOccurrence', () => {
  it('accepts an RRULE: prefix and returns null for garbage', () => {
    expect(nextOccurrence('RRULE:FREQ=DAILY', et(2026, 12, 2))).toEqual(et(2026, 12, 3))
    expect(nextOccurrence('not a rule', et(2026, 12, 2))).toBeNull()
  })

  it('ends when the series is exhausted', () => {
    expect(nextOccurrence('FREQ=DAILY;COUNT=1', et(2026, 12, 2))).toBeNull()
  })
})

describe('describeRecurrence', () => {
  it('names presets and describes custom rules', () => {
    expect(describeRecurrence('FREQ=WEEKLY;INTERVAL=2')).toBe('Every 2 weeks')
    expect(describeRecurrence('FREQ=WEEKLY;BYDAY=SU')).toMatch(/week/i)
  })
})
