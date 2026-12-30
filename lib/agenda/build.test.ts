import { describe, expect, it } from 'vitest'
import { buildAgenda, type AgendaAssignment, type AgendaData } from './build'

// Thursday 17 Dec 2026, 1:00 PM Eastern.
const NOW = new Date('2026-12-17T18:00:00Z')
const EMPTY: AgendaData = {
  courses: [], assignments: [], objectives: [], interviews: [], contacts: [], deadlines: [], bubbles: [], fasts: [],
  hairPhotos: [], reading: [], readingGoal: null, nodes: [],
}
const build = (d: Partial<AgendaData>) => buildAgenda({ ...EMPTY, ...d }, NOW)
const titles = (d: Partial<AgendaData>) => build(d).map(i => i.title)

const COM = { slug: 'com318', code: 'COM 318', name: 'Principles of Persuasion' }
let n = 0
const task = (p: Partial<AgendaAssignment>): AgendaAssignment => ({
  id: `a${n++}`, course: 'com318', title: 'Quiz', kind: 'quiz', status: 'todo',
  opens_at: null, due_at: null, target_date: null, sort: 0, ...p,
})

describe('buildAgenda', () => {
  it('shows an exam that opens within a week, with when it opens and closes', () => {
    const exam = task({ title: 'Exam 1', kind: 'exam', opens_at: '2026-12-18T05:00:00Z', due_at: '2026-12-19T04:30:00Z' })
    const far = task({ title: 'Exam 2', kind: 'exam', opens_at: '2027-01-04T05:00:00Z', due_at: '2027-01-05T04:30:00Z' })
    const items = build({ courses: [COM], assignments: [exam, far] })
    expect(items.map(i => [i.title, i.urgent])).toEqual([['COM 318 Exam 1', true]])
    expect(items[0].detail).toMatch(/^Opens Tomorrow/)
  })

  it('folds the day\'s quizzes for a course into one line and skips work planned for later', () => {
    const closes = '2026-12-21T04:30:00Z'
    const items = build({
      courses: [COM],
      assignments: [
        task({ title: 'Quiz 1', target_date: '2026-12-17', due_at: closes }),
        task({ title: 'Quiz 2', target_date: '2026-12-16', due_at: closes }),
        task({ title: 'Quiz 4', target_date: '2026-12-20', due_at: '2026-12-28T04:30:00Z' }),
      ],
    })
    expect(items.map(i => [i.title, i.detail])).toEqual([['COM 318: 2 quizzes', 'First closes Sun 11:30 PM']])
  })

  it('ignores study work for courses that are not active, and work that has closed', () => {
    const items = build({
      courses: [COM],
      assignments: [
        task({ course: 'phys272', target_date: '2026-12-17' }),
        task({ target_date: '2026-12-10', due_at: '2026-12-12T04:30:00Z' }),
      ],
      objectives: [
        { course: 'phys272', minutes: 60, plan_date: '2026-12-15' },
        { course: 'com318', minutes: 90, plan_date: '2026-12-16' },
        { course: 'com318', minutes: 45, plan_date: '2026-12-17' },
        { course: 'com318', minutes: 30, plan_date: '2026-12-18' },
      ],
    })
    expect(items.map(i => [i.title, i.detail])).toEqual([['Study COM 318', '2 objectives, 2h 15m']])
  })

  it('lists a few follow-ups by name and folds a backlog into one line', () => {
    const c = (id: string) => ({ id, name: id, company: null, next_action: null, next_action_date: '2026-12-16T15:00:00Z' })
    expect(titles({ contacts: [c('Samson')] })).toContain('Follow up with Samson')
    expect(titles({ contacts: ['A', 'B', 'C', 'D'].map(c) })).toContain('4 follow-ups due')
    expect(titles({ contacts: [{ ...c('Nate'), next_action_date: '2026-12-18T15:00:00Z' }] })).not.toContain('Follow up with Nate')
  })

  it('does not nag about routines that have lapsed', () => {
    expect(titles({ hairPhotos: [{ taken_on: '2026-11-01' }], readingGoal: 30 })).toEqual(titles({}))
  })

  it('asks for hair photos once a week, urgently on Sunday', () => {
    const hair = (taken_on: string, now: Date) =>
      buildAgenda({ ...EMPTY, hairPhotos: [{ taken_on }] }, now).find(i => i.id === 'hair')
    const sunday = new Date('2026-12-20T18:00:00Z')
    expect(hair('2026-12-13', NOW)).toBeUndefined()
    expect(hair('2026-12-16', sunday)).toMatchObject({ detail: 'Last taken Wed, Dec 16', urgent: true })
    expect(hair('2026-12-20', sunday)).toBeUndefined()
    expect(hair('2026-12-09', NOW)?.urgent).toBe(false)
  })

  it('flags a silent compute node only once it has been quiet for a while', () => {
    const node = (received_at: string) => [{ host_name: 'STEPHENPC', received_at }]
    expect(titles({ nodes: node('2026-12-17T17:59:30Z') })).not.toContain('STEPHENPC is offline')
    expect(titles({ nodes: node('2026-12-17T16:00:00Z') })).toContain('STEPHENPC is offline')
  })
})
