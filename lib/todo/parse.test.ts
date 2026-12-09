import { describe, expect, it } from 'vitest'
import { parseTodoInput } from '@/lib/todo/parse'
import { formatDue } from '@/lib/todo/dates'

// Wednesday 2 Dec 2026, 4:00 PM Eastern.
const NOW = new Date(2026, 11, 2, 16, 0, 0)
const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min).toISOString()
const parse = (s: string) => parseTodoInput(s, NOW)

describe('parseTodoInput dates', () => {
  const cases: [string, string, string | null][] = [
    ['buy milk', 'buy milk', null],
    ['buy 2 eggs', 'buy 2 eggs', null],
    ['call mom tomorrow', 'call mom', at(2026, 12, 3)],
    ['call mom tomorrow 5pm', 'call mom', at(2026, 12, 3, 17)],
    ['day after tomorrow dentist', 'dentist', at(2026, 12, 4)],
    ['pay rent today', 'pay rent', at(2026, 12, 2, 23, 59)],
    ['pay rent today at 6pm', 'pay rent', at(2026, 12, 2, 18)],
    ['movie tonight', 'movie', at(2026, 12, 2, 20)],
    ['send report eod', 'send report', at(2026, 12, 2, 17)],
    ['lunch noon tomorrow', 'lunch', at(2026, 12, 3, 12)],
    ['review deck friday', 'review deck', at(2026, 12, 4)],
    ['review deck next friday 9:30am', 'review deck', at(2026, 12, 11, 9, 30)],
    ['gym wednesday', 'gym', at(2026, 12, 9)],
    ['gym next wednesday', 'gym', at(2026, 12, 9)],
    ['plan trip next week', 'plan trip', at(2026, 12, 9)],
    ['clean room this weekend', 'clean room', at(2026, 12, 5)],
    ['renew pass in 3 days', 'renew pass', at(2026, 12, 5)],
    ['check oven in 2 hours', 'check oven', at(2026, 12, 2, 18)],
    ['submit app dec 12', 'submit app', at(2026, 12, 12)],
    ['submit app December 12th 3pm', 'submit app', at(2026, 12, 12, 15)],
    ['taxes apr 15', 'taxes', at(2027, 4, 15)],
    ['party 12/31', 'party', at(2026, 12, 31)],
    ['party 1/5/2027 8pm', 'party', at(2027, 1, 5, 20)],
    ['standup 3pm', 'standup', at(2026, 12, 3, 15)],
    ['standup 5pm', 'standup', at(2026, 12, 2, 17)],
    ['meet at 8 tomorrow', 'meet', at(2026, 12, 3, 8)],
  ]
  it.each(cases)('%s', (input, title, due) => {
    const p = parse(input)
    expect(p.title).toBe(title)
    expect(p.dueAt).toBe(due)
    expect(p.hadDateToken).toBe(due !== null)
  })
})

describe('parseTodoInput tokens', () => {
  it('pulls priority, tags and project out of the title', () => {
    const p = parse('ship invoice !p1 #money #errands @SBS tomorrow')
    expect(p).toMatchObject({ title: 'ship invoice', priority: 1, tags: ['money', 'errands'], project: 'SBS' })
    expect(p.dueAt).toBe(at(2026, 12, 3))
  })

  it('leaves emails and mid-word symbols alone', () => {
    expect(parse('email a@b.com about c#').title).toBe('email a@b.com about c#')
  })

  it('falls back to the raw text when only tokens were typed', () => {
    expect(parse('tomorrow').title).toBe('tomorrow')
  })
})

describe('formatDue', () => {
  it('labels days relative to now and hides the end-of-day time', () => {
    expect(formatDue(at(2026, 12, 2, 23, 59), NOW)).toBe('Today')
    expect(formatDue(at(2026, 12, 2, 18), NOW)).toBe('Today 6:00 PM')
    expect(formatDue(at(2026, 12, 3), NOW)).toBe('Tomorrow 9:00 AM')
    expect(formatDue(at(2026, 12, 1, 9), NOW)).toBe('Yesterday 9:00 AM')
    expect(formatDue(at(2026, 12, 5, 9), NOW)).toBe('Sat 9:00 AM')
    expect(formatDue(at(2027, 4, 15), NOW)).toBe('Apr 15 9:00 AM')
  })
})

describe('device time zone', () => {
  it('reads times as Eastern on a device set elsewhere', () => {
    const eastern = parse('call mom tomorrow 5pm').dueAt
    const tz = process.env.TZ
    process.env.TZ = 'Asia/Tokyo'
    try {
      expect(parseTodoInput('call mom tomorrow 5pm', NOW).dueAt).toBe(eastern)
      expect(parseTodoInput('pay rent today', NOW).dueAt).toBe(parse('pay rent today').dueAt)
    } finally {
      process.env.TZ = tz
    }
  })
})
