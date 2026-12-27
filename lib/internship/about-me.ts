// Reads the About Me page. It stays free-form Markdown, but a few parts have a
// fixed shape because tailored resumes copy them word for word:
//   ## Header / ## Education   "- Key: value" lines
//   ## Skills                  "- Group: a, b, c" lines
//   ## Experience / Projects / Leadership   "### Name" + Role, Place, Dates, facts
// Sections with any other name (notes, things still being learned) never reach a resume.

export type EntrySection = 'experience' | 'projects' | 'leadership'

export interface ProfileEntry {
  name: string
  section: EntrySection
  role: string
  place: string
  dates: string
  facts: string[]
}

export interface AboutMe {
  name: string
  contact: string
  school: string
  schoolPlace: string
  degree: string
  graduation: string
  educationLines: string[]
  coursework: string[]
  skills: { group: string; items: string[] }[]
  entries: ProfileEntry[]
}

const ENTRY_SECTIONS: EntrySection[] = ['experience', 'projects', 'leadership']

export function splitList(value: string): string[] {
  const out: string[] = []
  let depth = 0
  let current = ''
  for (const ch of value) {
    if (ch === '(') depth++
    if (ch === ')') depth = Math.max(0, depth - 1)
    if (ch === ',' && depth === 0) {
      out.push(current)
      current = ''
    } else current += ch
  }
  return [...out, current].map(s => s.trim().replace(/\.$/, '')).filter(Boolean)
}

function bullet(line: string): string | null {
  return line.match(/^\s*[-*]\s+(.*\S)\s*$/)?.[1].replace(/\*\*/g, '') ?? null
}

function keyed(text: string): [string, string] | null {
  const m = text.match(/^([A-Za-z][A-Za-z &/+-]{0,40}):\s+(.+)$/)
  return m ? [m[1].trim(), m[2].trim()] : null
}

export function parseAboutMe(markdown: string): AboutMe {
  const about: AboutMe = {
    name: '', contact: '', school: '', schoolPlace: '', degree: '', graduation: '',
    educationLines: [], coursework: [], skills: [], entries: [],
  }
  let section = ''
  let entry: ProfileEntry | null = null

  for (const line of markdown.split(/\r?\n/)) {
    const h2 = line.match(/^##\s+(.*\S)\s*$/)
    if (h2) {
      section = h2[1].toLowerCase()
      entry = null
      continue
    }
    const h3 = line.match(/^###\s+(.*\S)\s*$/)
    if (h3) {
      const kind = ENTRY_SECTIONS.find(s => s === section)
      entry = kind ? { name: h3[1], section: kind, role: '', place: '', dates: '', facts: [] } : null
      if (entry) about.entries.push(entry)
      continue
    }
    const text = bullet(line)
    if (!text) continue
    const pair = keyed(text)
    const key = pair?.[0].toLowerCase()
    const value = pair?.[1] ?? ''

    if (section === 'header') {
      if (key === 'name') about.name = value
      else if (key === 'contact') about.contact = value
    } else if (section === 'education') {
      if (key === 'school') about.school = value
      else if (key === 'place') about.schoolPlace = value
      else if (key === 'degree') about.degree = value
      else if (key === 'graduation') about.graduation = value
      else if (key === 'coursework') about.coursework = splitList(value)
      // The GPA line has one home, the setting he types it into.
      else if (!/\bgpa\b/i.test(text)) about.educationLines.push(text)
    } else if (section === 'skills') {
      if (pair) about.skills.push({ group: pair[0], items: splitList(value) })
    } else if (entry) {
      if (key === 'role') entry.role = value
      else if (key === 'place') entry.place = value
      else if (key === 'dates') entry.dates = value
      else entry.facts.push(text)
    }
  }
  return about
}

/** What has to be filled in before a resume can be built. */
export function missingFromAboutMe(about: AboutMe): string[] {
  const missing: string[] = []
  if (!about.name) missing.push('Name (Header)')
  if (!about.contact) missing.push('Contact (Header)')
  if (!about.school) missing.push('School (Education)')
  if (!about.degree) missing.push('Degree (Education)')
  if (!about.graduation) missing.push('Graduation (Education)')
  if (!about.skills.length) missing.push('Skills')
  if (!about.entries.some(e => e.facts.length)) missing.push('Experience or Projects')
  return missing
}

export interface FinishedProject {
  name: string
  place: string
  /** YYYY-MM */
  start: string
  end: string
  skills: string[]
  facts: string[]
}

const MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.']
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

export function monthLabel(month: string): string {
  const [year, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} ${year}`
}

/** Writes a project he has finished to the top of Projects, and any skill About
 *  Me doesn't list yet to a "Project Skills" line. */
export function addProjectToAboutMe(markdown: string, p: FinishedProject): string {
  const dates = p.start === p.end ? monthLabel(p.end) : `${monthLabel(p.start)} - ${monthLabel(p.end)}`
  const entry = [
    `### ${oneLine(p.name)}`,
    '- Role: Solo Build',
    ...(oneLine(p.place) ? [`- Place: ${oneLine(p.place)}`] : []),
    `- Dates: ${dates}`,
    ...p.facts.map(oneLine).filter(Boolean).map(f => `- ${f}`),
  ]
  const known = new Set(parseAboutMe(markdown).skills.flatMap(g => g.items.map(i => i.toLowerCase())))
  const fresh = p.skills.map(oneLine).filter(s => s && !known.has(s.toLowerCase()))

  const lines = markdown.split(/\r?\n/)
  const heading = (name: string) => lines.findIndex(l => new RegExp(`^##\\s+${name}\\s*$`, 'i').test(l))
  const projects = heading('projects')
  if (projects >= 0) lines.splice(projects + 1, 0, '', ...entry)
  else lines.push('', '## Projects', '', ...entry)

  if (fresh.length) {
    const own = lines.findIndex(l => /^-\s+Project Skills:/i.test(l))
    const skills = heading('skills')
    if (own >= 0) lines[own] = `${lines[own].trimEnd()}, ${fresh.join(', ')}`
    else if (skills >= 0) {
      let at = skills + 1
      while (at < lines.length && !/^##\s/.test(lines[at])) at++
      while (at > skills + 1 && !lines[at - 1].trim()) at--
      lines.splice(at, 0, `- Project Skills: ${fresh.join(', ')}`)
    }
  }
  return lines.join('\n')
}
