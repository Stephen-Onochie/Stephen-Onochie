import { describe, expect, it } from 'vitest'
import { missingFromAboutMe, parseAboutMe, splitList } from './about-me'
import {
  PAGE_LINES,
  assembleResume,
  countPdfPages,
  estimateLines,
  fitToPage,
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

describe('fitToPage', () => {
  it('trims a long resume to one page and leaves a short one alone', () => {
    const about = parseAboutMe(ABOUT)
    const { resume } = assembleResume(about, draft(), 'engineering')
    expect(fitToPage(resume).trimmed).toBe(0)
    const long = {
      ...resume,
      entries: Array.from({ length: 9 }, (_, i) => ({ ...resume.entries[0], name: `P${i}`, bullets: Array(6).fill('word '.repeat(40)) })),
    }
    const fitted = fitToPage(long)
    expect(fitted.trimmed).toBeGreaterThan(0)
    expect(estimateLines(fitted.resume)).toBeLessThanOrEqual(PAGE_LINES)
    expect(fitted.resume.entries[0].name).toBe('P0')
  })
})

describe('files', () => {
  it('names files without characters OneDrive rejects', () => {
    expect(resumeFileName('AT&T: Labs', 'SWE Intern / Summer "27"', 'docx')).toBe('Stephen Onochie - AT and T Labs - SWE Intern Summer 27.docx')
  })
  it('counts pages, not the page tree', () => {
    expect(countPdfPages(Buffer.from('/Type /Pages /Type /Page\n/Type/Page>>'))).toBe(2)
  })
})
