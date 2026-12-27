import { describe, expect, it } from 'vitest'
import type { Application, Contact } from '@/types/internship'
import { buildTodayQueue, trackOf, warmContacts } from './queue'
import { allTimeTotals, breakdown } from './reminders'

const NOW = new Date('2026-12-28T15:00:00Z')
let seq = 0
function app(over: Partial<Application>): Application {
  seq++
  return {
    id: `a${seq}`, company: `Company${seq}`, role_title: 'Software Engineering Intern', stage: 'wishlist', lane: 'lane2_portal',
    city_tag: 'other', priority: 'low', deadline: null, applied_at: null, closed_reason: null, closed_from: null, focus_area_id: null,
    referral_status: 'none', eligibility_flags: [], posted_at: '2026-12-10T12:00:00Z', scraped_at: null, created_at: '2026-12-10T12:00:00Z',
    ...over,
  } as Application
}
const contact = (company: string) => ({ name: 'Pat', company }) as Contact
const run = (apps: Application[], contacts: Contact[] = [], skipIds?: Set<string>) =>
  buildTodayQueue({ apps, contacts, salesAreaIds: new Set(['sales']), mix: { engineering: 3, sales: 2 }, skipIds, now: NOW })

describe('trackOf', () => {
  it('reads the title, and trusts a sales focus area', () => {
    const t = (role_title: string, focus_area_id: string | null = null) => trackOf({ role_title, focus_area_id }, new Set(['sales']))
    expect(t('Sales Development Representative Intern')).toBe('sales')
    expect(t('Solutions Engineering Intern')).toBe('sales')
    expect(t('Embedded Software Intern')).toBe('engineering')
    expect(t('Summer Analyst', 'sales')).toBe('sales')
  })
})

describe('warmContacts', () => {
  it('matches whole company names only', () => {
    const apps = [app({ company: 'Oracle America, Inc.' }), app({ company: 'Oraclete' })]
    const warm = warmContacts(apps, [contact('Oracle'), contact('')])
    expect(warm.has(apps[0].id)).toBe(true)
    expect(warm.has(apps[1].id)).toBe(false)
  })
})

describe('buildTodayQueue', () => {
  it('keeps the mix and tops up a short track', () => {
    const eng = Array.from({ length: 6 }, () => app({}))
    const sales = app({ role_title: 'Sales Intern' })
    const q = run([...eng, sales])
    expect(q.picks).toHaveLength(5)
    expect(q.picks.filter(p => p.track === 'sales')).toHaveLength(1)
  })
  it('puts a company he knows first and takes one card per company', () => {
    const a = app({ company: 'Acme', posted_at: '2026-12-01T00:00:00Z' })
    const twin = app({ company: 'Acme Inc' })
    const fresh = app({ posted_at: '2026-12-28T00:00:00Z' })
    const q = run([fresh, twin, a], [contact('Acme')])
    expect(q.picks[0].app.company).toMatch(/Acme/)
    expect(q.picks).toHaveLength(2)
  })
  it('counts today, and skips ineligible, closed-deadline and already-applied copies', () => {
    const copy = app({})
    const q = run(
      [
        app({ stage: 'applied', applied_at: '2026-12-28T13:00:00Z' }),
        app({ eligibility_flags: ['upperclass'] }),
        app({ deadline: '2026-12-20T00:00:00Z' }),
        copy,
        app({}),
      ],
      [],
      new Set([copy.id])
    )
    expect(q).toMatchObject({ done: 1, target: 5, ineligible: 1 })
    expect(q.picks).toHaveLength(1)
  })
})

describe('closed cards in the totals', () => {
  const sent = { applied_at: '2026-12-01T00:00:00Z' }
  const apps = [
    app({ ...sent, stage: 'closed', closed_reason: 'rejected', closed_from: 'oa' }),
    app({ ...sent, stage: 'closed', closed_reason: 'rejected', closed_from: 'applied' }),
    app({ ...sent, stage: 'applied' }),
    app({ ...sent, stage: 'interview' }),
  ]
  it('count for the stage they closed from, once', () => {
    expect(allTimeTotals(apps)).toMatchObject({ sent: 4, reachedOA: 2, reachedInterview: 1, rejected: 2, responseRate: 75 })
  })
  it('group for the breakdown', () => {
    expect(breakdown([...apps, app({})], a => a.lane)).toEqual([{ key: 'lane2_portal', sent: 4, answered: 3, interviews: 1 }])
  })
})
