import { describe, expect, it } from 'vitest'
import { anglesToShoot, firstAndLatest, formatDay, groupWeeks, nextSunday, weekNumber, weekOf } from './weeks'
import type { HairAngle } from '@/types/hair'

const photo = (taken_on: string, angle: HairAngle, time = '20:00') => ({ taken_on, angle, created_at: `${taken_on}T${time}:00Z` })

describe('hair weeks', () => {
  it('starts weeks on Sunday, across a year end', () => {
    expect(weekOf('2026-12-30')).toBe('2026-12-27')
    expect(weekOf('2027-01-02')).toBe('2026-12-27')
    expect(weekOf('2027-01-03')).toBe('2027-01-03')
    expect(nextSunday('2026-12-30')).toBe('2027-01-03')
    expect(nextSunday('2027-01-03')).toBe('2027-01-10')
    expect(formatDay('2027-01-03')).toBe('Sun, Jan 3')
  })

  it('counts from the week of the first photo, across the clock change', () => {
    expect(weekNumber('2026-12-30', '2026-12-30')).toBe(0)
    expect(weekNumber('2026-12-30', '2027-01-03')).toBe(1)
    expect(weekNumber('2026-12-30', '2027-03-21')).toBe(12)
  })

  it('groups newest week first with angles in shooting order', () => {
    const weeks = groupWeeks([photo('2026-12-30', 'crown'), photo('2027-01-10', 'front'), photo('2026-12-30', 'left')])
    expect(weeks.map(w => [w.number, w.photos.map(p => p.angle)])).toEqual([[2, ['front']], [0, ['left', 'crown']]])
  })

  it('asks only for the angles missing this week', () => {
    const some = [photo('2026-12-30', 'left'), photo('2026-12-30', 'front')]
    expect(anglesToShoot(some, '2026-12-31')).toEqual(['right', 'crown'])
    expect(anglesToShoot(some, '2027-01-03')).toHaveLength(4)
    expect(anglesToShoot([], '2026-12-30')).toHaveLength(4)
  })

  it('compares only once an angle has photos from two weeks', () => {
    const first = photo('2026-12-30', 'left')
    const retake = photo('2026-12-31', 'left')
    expect(firstAndLatest([retake, first], 'left')).toBeNull()
    const latest = photo('2027-01-10', 'left')
    expect(firstAndLatest([latest, retake, first], 'left')).toEqual([first, latest])
    expect(firstAndLatest([latest, first], 'crown')).toBeNull()
  })
})
