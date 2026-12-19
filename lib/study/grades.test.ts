import { describe, expect, it } from 'vitest'
import { courseStanding, letterFor } from './grades'
import { dueSoon, workDay } from './assignments'
import type { Grading, StudyAssignment } from '@/types/study'

const GRADING: Grading = {
  groups: [
    { key: 'exams', label: 'Exams', points: 70 },
    { key: 'quizzes', label: 'Quizzes', points: 30, drop_lowest: 1 },
  ],
  scale: [
    { letter: 'A', min: 93 },
    { letter: 'A-', min: 90 },
    { letter: 'B+', min: 87 },
    { letter: 'F', min: 0 },
  ],
  target: 'A',
}

let n = 0
const item = (p: Partial<StudyAssignment>): StudyAssignment => ({
  id: `a${n++}`, course: 'com318', title: 'x', kind: 'quiz', grade_group: 'quizzes',
  opens_at: null, due_at: null, target_date: null, status: 'todo',
  points_possible: 2.5, points_earned: null, minutes: null, notes: null, link: null, sort: 0, done_at: null,
  ...p,
})
const quiz = (earned: number) => item({ status: 'done', points_earned: earned })

describe('courseStanding', () => {
  it('has no grade before anything is scored, and the whole A budget left', () => {
    const s = courseStanding(GRADING, [item({})])
    expect(s.percent).toBeNull()
    expect(s.lost).toBe(0)
    expect(s.budget).toBe(7)
    expect(s.bestLetter).toBe('A')
  })

  it('drops the lowest quiz once there is more than one', () => {
    expect(courseStanding(GRADING, [quiz(1.5)]).lost).toBe(1)
    const s = courseStanding(GRADING, [quiz(2.5), quiz(1.5), quiz(2)])
    expect(s.lost).toBe(0.5)
    expect(s.groups[1].dropped).toBe(1)
  })

  it('counts exam losses and reports the best letter still reachable', () => {
    const exam = item({ kind: 'exam', grade_group: 'exams', status: 'done', points_possible: 70 / 3, points_earned: (70 / 3) * 0.7 })
    const s = courseStanding(GRADING, [exam, quiz(2.5)])
    expect(s.lost).toBeCloseTo(7)
    expect(s.bestLetter).toBe('A')
    expect(letterFor(92.9, GRADING)).toBe('A-')
  })

  it('ignores skipped and unscored items', () => {
    const s = courseStanding(GRADING, [item({ status: 'skipped', points_earned: 0 }), item({ status: 'done' })])
    expect(s.possible).toBe(0)
  })
})

describe('dueSoon', () => {
  // Monday 21 Dec 2026, 9:00 AM Eastern.
  const NOW = new Date('2026-12-21T14:00:00Z')
  const closes = '2026-12-28T04:30:00Z' // Sun 27 Dec, 11:30 PM Eastern

  it('shows work planned for today or earlier, and hides what is planned later', () => {
    const today = item({ title: 'Quiz 1', target_date: '2026-12-21', due_at: closes })
    const later = item({ title: 'Quiz 4', target_date: '2026-12-23', due_at: closes })
    expect(dueSoon([later, today], NOW).map(a => a.title)).toEqual(['Quiz 1'])
  })

  it('shows anything closing within two days whatever its plan, and nothing closed or done', () => {
    const closing = item({ title: 'Closing', target_date: '2026-12-30', due_at: '2026-12-23T04:30:00Z' })
    const closed = item({ title: 'Closed', target_date: '2026-12-19', due_at: '2026-12-20T04:30:00Z' })
    const done = item({ title: 'Done', target_date: '2026-12-21', status: 'done' })
    expect(dueSoon([closing, closed, done], NOW).map(a => a.title)).toEqual(['Closing'])
  })

  it('falls back to the Eastern due day when there is no target day', () => {
    expect(workDay(item({ due_at: closes }))).toBe('2026-12-27')
  })
})
