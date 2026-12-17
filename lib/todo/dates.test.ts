import { describe, expect, it } from 'vitest'
import { dayChoices, dueFromParts, dueParts, endOfDayIn, formatDue, moveToDay } from '@/lib/todo/dates'

// Thursday 17 Dec 2026, 1:00 PM Eastern.
const NOW = new Date('2026-12-17T18:00:00Z')

describe('scheduling helpers', () => {
  it('stores a day without a time as 23:59 Eastern', () => {
    expect(endOfDayIn(0, NOW)).toBe('2026-12-18T04:59:00.000Z')
    expect(formatDue(endOfDayIn(1, NOW), NOW)).toBe('Tomorrow')
  })
  it('keeps the time of day when a timed task moves', () => {
    expect(moveToDay('2026-12-17T20:30:00.000Z', '2026-12-21')).toBe('2026-12-21T20:30:00.000Z')
    expect(moveToDay(endOfDayIn(0, NOW), '2026-12-21')).toBe('2026-12-22T04:59:00.000Z')
    // Across the March clock change 3:30 PM stays 3:30 PM.
    expect(moveToDay('2026-12-17T20:30:00.000Z', '2027-03-20')).toBe('2027-03-20T19:30:00.000Z')
  })
  it('round-trips through date and time inputs', () => {
    expect(dueParts('2026-12-17T20:30:00.000Z')).toEqual({ date: '2026-12-17', time: '15:30' })
    expect(dueParts(endOfDayIn(0, NOW))).toEqual({ date: '2026-12-17', time: '' })
    expect(dueFromParts('2026-12-17', '15:30')).toBe('2026-12-17T20:30:00.000Z')
    expect(dueFromParts('', '15:30')).toBe(null)
  })
  it('offers each day once', () => {
    expect(dayChoices(NOW).map(c => [c.id, c.date])).toEqual([
      ['today', '2026-12-17'], ['tomorrow', '2026-12-18'], ['weekend', '2026-12-19'], ['next-week', '2026-12-21'],
    ])
    const sunday = dayChoices(new Date('2026-12-20T18:00:00Z'))
    expect(new Set(sunday.map(c => c.date)).size).toBe(sunday.length)
  })
})
