import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { addProjectToAboutMe, missingFromAboutMe, parseAboutMe, splitList } from './about-me'
import { buildResumePdf, printable } from './resume-pdf'
import {
  assembleResume,
  resumeFileName,
  unsupported,
  type ResumeDraft,
} from './resume'

const ABOUT = `# About me

## Header
- Name: Ada Example
- Contact: Springfield, IN | 555-0100 | ada@example.com

## Education
- School: Example University
- Place: Springfield, IN
- Degree: Bachelor of Science, Computer Engineering
- Graduation: May 2029
- Concentration: Microelectronics
- GPA: 4.00
- Coursework: Data Structures, Signals (ECE 201, honors), Physics

## Skills
- Languages: Python, C++
- Tools: KiCad, Git

## Projects
### Sensor Board
- Role: Lead
- Place: Springfield, IN
- Dates: Aug. 2026 - Present
- Designing a 4-layer board in KiCad for 3 sensors

### Web Shop
- Dates: 2025
- Built a store in Python that served 1,200 users

## Notes (never used on a resume)
- Learning Verilog
`

const draft = (over: Partial<ResumeDraft> = {}): ResumeDraft => ({
  coursework: ['Physics'],
  skills: [{ group: 'Languages', items: ['python', 'C++'] }],
  entries: [{ name: 'Sensor Board', bullets: ['Designing a 4-layer board in KiCad for 3 sensors.'] }],
  matched: [],
  gaps: [],
  ...over,
})

describe('parseAboutMe', () => {
  const about = parseAboutMe(ABOUT)
  it('reads the fixed parts', () => {
    expect(about.name).toBe('Ada Example')
    expect(about.graduation).toBe('May 2029')
    expect(about.educationLines).toEqual(['Concentration: Microelectronics'])
    expect(about.coursework).toEqual(['Data Structures', 'Signals (ECE 201, honors)', 'Physics'])
    expect(about.entries.map(e => [e.name, e.section, e.role])).toEqual([
      ['Sensor Board', 'projects', 'Lead'],
      ['Web Shop', 'projects', ''],
    ])
    expect(missingFromAboutMe(about)).toEqual([])
  })
  it('keeps notes and the GPA out', () => {
    expect(JSON.stringify(about)).not.toMatch(/Verilog|4\.00/)
  })
  it('says what an empty page is missing', () => {
    expect(missingFromAboutMe(parseAboutMe(''))).toContain('Skills')
  })
  it('splits lists outside brackets only', () => {
    expect(splitList('a, b (c, d), e.')).toEqual(['a', 'b (c, d)', 'e'])
  })
})

describe('assembleResume', () => {
  const about = parseAboutMe(ABOUT)
  it('copies dates and roles from About Me and keeps supported bullets', () => {
    const { resume, report } = assembleResume(about, draft(), 'engineering')
    expect(resume.entries[0]).toMatchObject({ role: 'Lead', dates: 'Aug. 2026 - Present', bullets: ['Designing a 4-layer board in KiCad for 3 sensors'] })
    expect(resume.skills).toEqual([{ group: 'Languages', items: ['Python', 'C++'] }])
    expect(resume.gpaLine).toBe('')
    expect(report.removed).toEqual([])
  })
  it('removes invented skills, entries, numbers and tools', () => {
    const { resume, report } = assembleResume(
      about,
      draft({
        skills: [{ group: 'Languages', items: ['Python', 'Verilog'] }],
        entries: [
          { name: 'Sensor Board', bullets: ['Cut noise 40% in KiCad', 'Simulated the board in Cadence', 'Designed a board for 1,200 users'] },
          { name: 'Rocket', bullets: ['Flew it'] },
        ],
      }),
      'engineering'
    )
    expect(resume.skills[0].items).toEqual(['Python'])
    expect(resume.entries).toEqual([])
    expect(report.removed).toHaveLength(5)
  })
  it('prints the GPA line only as typed', () => {
    expect(assembleResume(about, draft(), 'sales', ' Major GPA: 1.23/4.00 ').resume.gpaLine).toBe('Major GPA: 1.23/4.00')
  })
  it('ignores ordinary capitals and slashed pairs', () => {
    expect(unsupported('Built Python/C++ tools', 'x', 'Python, C++')).toBeNull()
    expect(unsupported('Built tools with CUDA', 'x', 'Python')).toBe('CUDA')
  })
})

describe('the PDF', () => {
  const about = parseAboutMe(ABOUT)
  const { resume } = assembleResume(about, draft(), 'engineering')
  it('keeps a short resume whole on one page', async () => {
    const { pdf, trimmed } = await buildResumePdf(resume)
    expect(trimmed).toBe(0)
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1)
  })
  it('trims a long one to one page', async () => {
    const entries = Array.from({ length: 9 }, (_, i) => ({ ...resume.entries[0], name: `P${i}`, bullets: Array(6).fill('word '.repeat(40)) }))
    const { pdf, trimmed } = await buildResumePdf({ ...resume, entries })
    expect(trimmed).toBeGreaterThan(0)
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1)
  })
  it('survives characters the font lacks', () => {
    expect(printable('HfO₂ ≥ 5 “ok” 日本')).toBe('HfO2  5 “ok” ')
  })
  it('opens Projects with one built from an idea', () => {
    const d = draft({ entries: [
      { name: 'Sensor Board', bullets: ['Designing a 4-layer board in KiCad'] },
      { name: 'Web Shop', bullets: ['Built a store in Python'] },
    ] })
    expect(assembleResume(about, d, 'engineering', '', ['web shop']).resume.entries.map(e => e.name)).toEqual(['Web Shop', 'Sensor Board'])
  })
})

describe('resumeFileName', () => {
  it('is his name and the company', () => {
    expect(resumeFileName('West Monroe')).toBe('StephenOnochie-WestMonroe.pdf')
    expect(resumeFileName('AT&T: Labs')).toBe('StephenOnochie-ATTLabs.pdf')
    expect(resumeFileName('Oracle', ['StephenOnochie-Oracle.pdf'])).toBe('StephenOnochie-Oracle-2.pdf')
  })
})

describe('adding a finished project', () => {
  const next = addProjectToAboutMe(ABOUT, {
    name: 'Cloud Lab', place: 'Avon, IN', start: '2026-12', end: '2027-01', skills: ['Terraform', 'python'], facts: ['Deployed 3 servers with Terraform'],
  })
  it('puts it first in Projects with its dates and new skills only', () => {
    const about = parseAboutMe(next)
    const first = about.entries.find(e => e.section === 'projects')
    expect(first).toMatchObject({ name: 'Cloud Lab', role: 'Solo Build', dates: 'Dec. 2026 - Jan. 2027', facts: ['Deployed 3 servers with Terraform'] })
    expect(about.skills.at(-1)).toEqual({ group: 'Project Skills', items: ['Terraform'] })
    expect(about.entries).toHaveLength(3)
  })
})
