import { describe, expect, it } from 'vitest'
import { buildAgenda, type AgendaData } from './build'

// Thursday 17 Dec 2026, 1:00 PM Eastern: PHYS and Discrete finals were
// yesterday, the Data Science exam is tomorrow at 7.
const NOW = new Date('2026-12-17T18:00:00Z')
const EMPTY: AgendaData = {
  objectives: [], interviews: [], contacts: [], deadlines: [], bubbles: [], fasts: [],
  waves: [], washDay: null, reading: [], readingGoal: null, nodes: [],
}
const build = (d: Partial<AgendaData>) => buildAgenda({ ...EMPTY, ...d }, NOW)
const titles = (d: Partial<AgendaData>) => build(d).map(i => i.title)

describe('buildAgenda', () => {
  it('shows the next exam and drops study work for exams that are over', () => {
    const items = build({
      objectives: [
        { course: 'phys272', minutes: 60, plan_date: '2026-12-15' },
        { course: 'ece20875', minutes: 90, plan_date: '2026-12-16' },
        { course: 'ece20875', minutes: 45, plan_date: '2026-12-17' },
        { course: 'ece20875', minutes: 30, plan_date: '2026-12-18' },
      ],
    })
    expect(items.map(i => [i.title, i.detail])).toEqual([
      ['ECE 20875 Exam 3', 'Tomorrow 7:00 PM'],
      ['Study Data Science', '2 objectives, 2h 15m'],
    ])
  })

  it('lists a few follow-ups by name and folds a backlog into one line', () => {
    const c = (id: string) => ({ id, name: id, company: null, next_action: null, next_action_date: '2026-12-16T15:00:00Z' })
    expect(titles({ contacts: [c('Samson')] })).toContain('Follow up with Samson')
    expect(titles({ contacts: ['A', 'B', 'C', 'D'].map(c) })).toContain('4 follow-ups due')
    expect(titles({ contacts: [{ ...c('Nate'), next_action_date: '2026-12-18T15:00:00Z' }] })).not.toContain('Follow up with Nate')
  })

  it('does not nag about routines that have lapsed', () => {
    expect(titles({ waves: [], washDay: 4, readingGoal: 30 })).toEqual(titles({}))
    const live = build({ waves: [{ session_date: '2026-12-16', session_type: 'morning' }], washDay: 4 })
    expect(live.find(i => i.app === 'waves')?.detail).toBe('Left: morning, afternoon, evening, wash day')
  })

  it('flags a silent compute node only once it has been quiet for a while', () => {
    const node = (received_at: string) => [{ host_name: 'STEPHENPC', received_at }]
    expect(titles({ nodes: node('2026-12-17T17:59:30Z') })).not.toContain('STEPHENPC is offline')
    expect(titles({ nodes: node('2026-12-17T16:00:00Z') })).toContain('STEPHENPC is offline')
  })
})
