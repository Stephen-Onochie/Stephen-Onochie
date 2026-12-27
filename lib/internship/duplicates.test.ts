import { describe, expect, it } from 'vitest'
import { duplicateBadge, findDuplicates, linkKey, sortByDuplicateGroup, type DuplicateInfo } from '@/lib/internship/duplicates'
import type { Application } from '@/types/internship'

let seq = 0
function app(over: Partial<Application> = {}): Application {
  seq++
  const id = `a${String(seq).padStart(5, '0')}`
  return {
    id,
    user_id: 'u',
    company: `Company ${seq}`,
    role_title: `Role ${seq}`,
    job_url: null,
    location: null,
    city_tag: 'other',
    lane: 'lane2_portal',
    role_type: 'swe',
    stage: 'wishlist',
    closed_reason: null,
    priority: 'low',
    is_paid_confirmed: true,
    deadline: null,
    applied_at: null,
    referral_status: 'none',
    notes: null,
    sort_order: 0,
    season: 'summer_2027',
    work_auth_flag: false,
    created_via: 'ingestion',
    source: null,
    focus_area_id: null,
    scraped_at: null,
    posted_at: null,
    expiry_kept: false,
    expiry_cleared_at: null,
    resume_version: null,
    eligibility_flags: [],
    eligibility_checked_at: null,
    closed_from: null,
    created_at: new Date(Date.UTC(2026, 10, 1, 0, seq)).toISOString(),
    updated_at: new Date(Date.UTC(2026, 10, 1, 0, seq)).toISOString(),
    ...over,
  }
}

describe('linkKey', () => {
  it('drops tracking params and keeps real ones, sorted', () => {
    expect(linkKey('https://Jobs.Example.com/apply/?utm_source=x&b=2&gclid=1&a=1#top')).toBe(
      'jobs.example.com/apply?a=1&b=2'
    )
  })

  it('collapses LinkedIn links to the job id', () => {
    expect(linkKey('https://in.linkedin.com/jobs/view/firmware-intern-at-acme-4012345678?trk=abc')).toBe(
      linkKey('https://www.linkedin.com/jobs/view/4012345678/')
    )
  })

  it('returns empty for blank or unparseable input', () => {
    expect(linkKey(null)).toBe('')
    expect(linkKey('   ')).toBe('')
    expect(linkKey('not a url')).toBe('')
  })
})

describe('findDuplicates: same posting (Tier A)', () => {
  it('groups exact company/title/city matches', () => {
    const cards = [1, 2, 3, 4].map(() =>
      app({ company: 'Rockwell Automation', role_title: 'Firmware Engineering Intern', location: 'Milwaukee, WI' })
    )
    const d = findDuplicates(cards)
    expect(d.size).toBe(4)
    for (const c of cards) {
      expect(d.get(c.id)!.sameCount).toBe(3)
      expect(d.get(c.id)!.otherLocationCount).toBe(0)
      expect(d.get(c.id)!.relatedIds).toHaveLength(3)
      expect(d.get(c.id)!.relatedIds).not.toContain(c.id)
    }
  })

  it('ignores a hand-typed trailing DUPE, company suffixes and season tags', () => {
    const a = app({ company: 'Renesas Electronics', role_title: 'Firmware Engineering Intern' })
    const b = app({ company: 'Renesas Electronics DUPE', role_title: 'Firmware Engineering Intern' })
    const c = app({ company: 'Renesas Electronics, Inc. dupe', role_title: 'Firmware Engineering Intern - Summer 2027' })
    const d = findDuplicates([a, b, c])
    expect(d.get(a.id)!.sameCount).toBe(2)
    expect(d.get(c.id)!.sameCount).toBe(2)
  })

  it('does not match two different IBM jobs that share a path but not a job id', () => {
    const a = app({
      company: 'IBM',
      role_title: 'Hardware Developer Intern',
      location: 'Austin, TX',
      job_url: 'https://careers.ibm.com/en_US/careers/JobDetail?jobId=51234',
    })
    const b = app({
      company: 'IBM',
      role_title: 'Power Firmware Developer Intern',
      location: 'Rochester, MN',
      job_url: 'https://careers.ibm.com/en_US/careers/JobDetail?jobId=50987',
    })
    expect(findDuplicates([a, b]).size).toBe(0)
  })

  it('does not match different jobs on a shared listing page', () => {
    const url = 'https://spacejobs.now/employers/lockheed-martin/internships'
    const a = app({ company: 'Lockheed Martin', role_title: 'Computer/Software Engineering Intern', job_url: url })
    const b = app({ company: 'Lockheed Martin', role_title: 'Electrical Test Engineering Intern', job_url: url })
    expect(findDuplicates([a, b]).size).toBe(0)
  })

  it('matches one requisition whose titles are worded differently', () => {
    const url = 'https://salesforce.wd12.myworkdayjobs.com/External_Career_Site/job/California---San-Francisco/Summer-2027-Intern---Software-Engineer_JR340771-1'
    const a = app({ company: 'Salesforce', role_title: 'Software Engineer Intern (Futureforce) 🔒', location: 'San Francisco, CA', job_url: url })
    const b = app({ company: 'Salesforce', role_title: 'Software Engineer Intern (Futureforce) 🔒', location: 'San Francisco, CA', job_url: url })
    const c = app({ company: 'Salesforce', role_title: 'Software Engineer Intern(Futureforce Sum…', location: 'Seattle, WA', job_url: `${url}?utm_source=simplify` })
    const d = findDuplicates([a, b, c])
    for (const x of [a, b, c]) {
      expect(d.get(x.id)!.sameCount).toBe(2)
      expect(d.get(x.id)!.otherLocationCount).toBe(0)
    }
  })

  it('matches LinkedIn links with different slugs but the same job id', () => {
    const a = app({ company: 'Acme', role_title: 'Embedded Intern', location: 'Indianapolis', job_url: 'https://www.linkedin.com/jobs/view/embedded-intern-at-acme-4012345678' })
    const b = app({ company: 'Acme', role_title: 'Embedded Systems Intern', location: 'Remote', job_url: 'https://uk.linkedin.com/jobs/view/4012345678/' })
    expect(findDuplicates([a, b]).get(a.id)!.sameCount).toBe(1)
  })

  it('treats a different id param as a different link', () => {
    const a = app({ company: 'Acme', role_title: 'Hardware Intern', location: 'Austin', job_url: 'https://jobs.acme.com/view?jobId=1&utm_medium=x' })
    const b = app({ company: 'Acme', role_title: 'Hardware Intern II', location: 'Boston', job_url: 'https://jobs.acme.com/view?jobId=1' })
    const c = app({ company: 'Acme', role_title: 'Hardware Intern II', location: 'Denver', job_url: 'https://jobs.acme.com/view?jobId=2' })
    const d = findDuplicates([a, b, c])
    expect(d.get(a.id)!.sameCount).toBe(1)
    expect(d.get(c.id)!.sameCount).toBe(0)
    expect(d.get(c.id)!.otherLocationCount).toBe(2)
  })
})

describe('findDuplicates: same role (Tier B)', () => {
  it('counts the same role in other cities as other locations', () => {
    const cards = ['Indianapolis, IN', 'Chicago, IL', 'Austin, TX'].map((location, i) =>
      app({ company: 'United Rentals', role_title: 'Sales Intern (Paid)', location, job_url: `https://jobs.unitedrentals.com/job/${i}` })
    )
    const d = findDuplicates(cards)
    for (const c of cards) {
      expect(d.get(c.id)!.sameCount).toBe(0)
      expect(d.get(c.id)!.otherLocationCount).toBe(2)
      expect(d.get(c.id)!.groupId).toBe(cards[0].id)
    }
  })

  it('lists same-posting cards before other locations', () => {
    const a = app({ company: 'Trane', role_title: 'Technical Sales Intern', location: 'Indy' })
    const b = app({ company: 'Trane', role_title: 'Technical Sales Intern', location: 'Chicago' })
    const c = app({ company: 'Trane', role_title: 'Technical Sales Intern', location: 'Indy' })
    const info = findDuplicates([a, b, c]).get(a.id)!
    expect(info.relatedIds).toEqual([c.id, b.id])
    expect(info.sameCount).toBe(1)
    expect(info.otherLocationCount).toBe(1)
  })
})

describe('findDuplicates: elsewhere', () => {
  const role = { company: 'Snowflake', role_title: 'Sales Development Representative Intern' }

  it('flags a wishlist card whose twin is applied', () => {
    const w = app({ ...role, location: 'Remote' })
    const a = app({ ...role, location: 'Remote', stage: 'applied' })
    const d = findDuplicates([w, a])
    expect(d.get(w.id)!.elsewhere).toBe('active')
    expect(d.get(a.id)!.elsewhere).toBeNull()
  })

  it('flags a wishlist card whose twin was closed', () => {
    const w = app({ ...role })
    const c = app({ ...role, stage: 'closed' })
    expect(findDuplicates([w, c]).get(w.id)!.elsewhere).toBe('closed')
  })

  it('prefers applied over closed', () => {
    const w = app({ ...role })
    const c = app({ ...role, stage: 'closed' })
    const i = app({ ...role, stage: 'interview' })
    const d = findDuplicates([w, c, i])
    expect(d.get(w.id)!.elsewhere).toBe('active')
    expect(d.get(i.id)!.elsewhere).toBe('closed')
  })
})

describe('findDuplicates: no match', () => {
  it('never matches blank company or title', () => {
    const cards = [
      app({ company: '', role_title: 'Intern' }),
      app({ company: '', role_title: 'Intern' }),
      app({ company: 'Acme', role_title: '' }),
      app({ company: 'Acme', role_title: '' }),
      app({ company: 'DUPE', role_title: 'Intern' }),
      app({ company: 'dupe', role_title: 'Intern' }),
    ]
    expect(findDuplicates(cards).size).toBe(0)
  })

  it('returns an empty map when nothing repeats', () => {
    expect(findDuplicates([app(), app(), app()]).size).toBe(0)
    expect(findDuplicates([]).size).toBe(0)
  })
})

describe('duplicateBadge', () => {
  const info = (over: Partial<DuplicateInfo> = {}): DuplicateInfo => ({
    groupId: 'g',
    sameCount: 0,
    otherLocationCount: 0,
    elsewhere: null,
    relatedIds: [],
    ...over,
  })

  it('is undefined without an entry', () => {
    expect(duplicateBadge(app(), undefined)).toBeUndefined()
  })

  it('puts Applied already first for a wishlist card', () => {
    const b = duplicateBadge(app(), info({ elsewhere: 'active', sameCount: 2, otherLocationCount: 3 }))
    expect(b).toEqual({ label: 'Applied already', tone: 'alert', title: 'You already have a card for this role in Applied or later.' })
  })

  it('never shows Applied already on a card that is not wishlist', () => {
    const b = duplicateBadge(app({ stage: 'closed' }), info({ elsewhere: 'active', sameCount: 1 }))
    expect(b!.label).toBe('Dupe ×2')
    expect(duplicateBadge(app({ stage: 'applied' }), info({ elsewhere: 'active' }))).toBeUndefined()
  })

  it('shows Dupe before Closed before and locations', () => {
    expect(duplicateBadge(app(), info({ sameCount: 2, elsewhere: 'closed', otherLocationCount: 4 }))).toEqual({
      label: 'Dupe ×3',
      tone: 'warn',
      title: '3 cards are this same posting.',
    })
  })

  it('shows Closed before ahead of locations, only on wishlist', () => {
    expect(duplicateBadge(app(), info({ elsewhere: 'closed', otherLocationCount: 4 }))!.label).toBe('Closed before')
    expect(duplicateBadge(app({ stage: 'oa' }), info({ elsewhere: 'closed', otherLocationCount: 4 }))!.label).toBe('5 locations')
  })

  it('falls back to locations', () => {
    expect(duplicateBadge(app(), info({ otherLocationCount: 23 }))).toEqual({
      label: '24 locations',
      tone: 'muted',
      title: 'Same role posted in 24 locations.',
    })
  })
})

describe('sortByDuplicateGroup', () => {
  it('keeps only duplicates, grouped, then by stage, then oldest first', () => {
    const lone = app()
    const x1 = app({ company: 'X', role_title: 'Intern', stage: 'closed' })
    const y1 = app({ company: 'Y', role_title: 'Intern' })
    const x2 = app({ company: 'X', role_title: 'Intern' })
    const x3 = app({ company: 'X', role_title: 'Intern' })
    const y2 = app({ company: 'Y', role_title: 'Intern' })
    const all = [y2, lone, x3, x1, y1, x2]
    const sorted = sortByDuplicateGroup(all, findDuplicates(all))
    expect(sorted.map(a => a.id)).toEqual([x2.id, x3.id, x1.id, y1.id, y2.id])
  })
})

describe('findDuplicates performance', () => {
  it('handles 2,000 cards well under 100 ms', () => {
    const cards: Application[] = []
    for (let i = 0; i < 2000; i++) {
      const g = i % 400
      cards.push(
        app({
          company: `Company ${g}`,
          role_title: i % 7 === 0 ? `Sales Intern ${g}` : `Engineering Intern ${g % 50}`,
          location: `City ${i % 13}`,
          job_url: i % 3 === 0 ? `https://jobs.example.com/listing/${g}` : `https://jobs.example.com/job/${i}?utm_source=x`,
        })
      )
    }
    findDuplicates(cards)
    const start = performance.now()
    const d = findDuplicates(cards)
    const ms = performance.now() - start
    expect(d.size).toBeGreaterThan(0)
    expect(ms).toBeLessThan(100)
  })
})
