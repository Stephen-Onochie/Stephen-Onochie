import { describe, expect, it } from 'vitest'
import { NAME_BLANK, NOTE_MAX, firstName, introNote, linkedinProfile, referralNote } from './connect'

const job = (role_title: string, company = 'Deloitte', applied_at: string | null = null) => ({ role_title, company, applied_at })

describe('notes', () => {
  it('writes the ask with a shortened title', () => {
    expect(referralNote(job('Tech & Transformation Intern, AI & Data, Data Modernization & Migration'), { name: 'Tom Lovell' })).toBe(
      "Hi Tom, hope you're doing well! I'm applying for the Tech & Transformation Intern role at Deloitte. Would you be open to referring me, or pointing me to someone on the team for a 10-minute chat? Happy to send my resume. Thanks either way! - Stephen"
    )
  })

  it('introduces him to someone new', () => {
    expect(introNote(job('Sales AI and Analytics Intern', 'ASICS'))).toBe(
      "Hi [first name], I'm a Computer Engineering sophomore at Purdue applying for the Sales AI and Analytics Intern role at ASICS. I'd love to hear how you got there and what the team looks for. Open to a 10-minute chat? Thanks! - Stephen"
    )
  })

  it('reads naturally for internships, seasons and applied cards', () => {
    expect(referralNote(job('Software Undergrad Engineering Internship', 'Apple'), { name: 'Rob York' })).toContain('for the Software Undergrad Engineering Internship at Apple.')
    expect(introNote(job('Sales Intern, Mid Market (Summer 2027)', 'Uber'))).toContain('for the Sales Intern, Mid Market role at Uber.')
    expect(referralNote(job('Data Intern', 'Apple', '2026-12-01T00:00:00Z'), { name: 'Rob York' })).toContain('I just applied for the Data Intern role')
  })

  it('never passes the cap, whatever the title, company or name', () => {
    const titles = ['', 'Intern', 'x'.repeat(200), 'Verizon Business Group: Public Sector - Business Development & Sales Ops Summer 2027 Internship',
      'Software Application Developer Intern, GOES-R Series Satellites, Total Operational Weather Readiness-Satellites (TOWR-S)', 'word '.repeat(60)]
    for (const t of titles) for (const c of ['IBM', 'Purdue RCAC (Rosen Center for Advanced Computing)', 'Y'.repeat(300)]) {
      for (const applied of [null, '2026-12-01T00:00:00Z']) {
        for (const name of ['Al', 'Wolfeschlegelsteinhausen Smith', '']) {
          expect(referralNote(job(t, c, applied), { name }).length).toBeLessThanOrEqual(NOTE_MAX)
          expect(introNote(job(t, c, applied), { name }).length).toBeLessThanOrEqual(NOTE_MAX)
        }
      }
    }
  })
})

it('leaves the name blank when it is not known', () => {
  expect(firstName("Samson T.'s roommate (name TBD)")).toBe(NAME_BLANK)
  expect(firstName('Dr. Thomas Beechem')).toBe('Thomas')
})

it('only opens LinkedIn addresses', () => {
  expect(linkedinProfile('linkedin.com/in/someone')).toBe('https://linkedin.com/in/someone')
  expect(linkedinProfile('javascript:alert(1)')).toBeNull()
  expect(linkedinProfile('https://evil.com/linkedin.com')).toBeNull()
})
