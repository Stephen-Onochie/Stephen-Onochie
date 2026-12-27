import type { AboutMe, EntrySection, ProfileEntry } from './about-me'

// Everything between the model's draft and the finished page. The model picks
// and words; names, roles, places, dates and the header are copied from About
// Me here, and any skill, number or named tool it can't back up is removed.

export type ResumeTrack = 'engineering' | 'consulting' | 'sales'

export interface ResumeDraft {
  coursework: string[]
  skills: { group: string; items: string[] }[]
  entries: { name: string; bullets: string[] }[]
  matched: string[]
  gaps: string[]
}

export interface ResumeEntry extends Omit<ProfileEntry, 'facts'> {
  bullets: string[]
}

export interface Resume {
  track: ResumeTrack
  name: string
  contact: string
  school: string
  schoolPlace: string
  degree: string
  graduation: string
  educationLines: string[]
  gpaLine: string
  coursework: string[]
  skills: { group: string; items: string[] }[]
  entries: ResumeEntry[]
}

export interface ResumeReport {
  matched: string[]
  gaps: string[]
  /** What the check took out because About Me doesn't back it up. */
  removed: string[]
  /** What was cut to keep the resume to one page. */
  trimmed: number
}

const norm = (s: string) => s.toLowerCase().replace(/[™®]/g, '').replace(/[^a-z0-9+#.]+/g, ' ').replace(/\.(?=\s|$)/g, '').trim()

function numbersIn(text: string): string[] {
  return Array.from(text.matchAll(/\d[\d,]*(?:\.\d+)?/g), m => m[0].replace(/,/g, ''))
}

// Tool and product names look different from prose: inner capitals, digits,
// all-caps, or a capital away from the start of the sentence.
function namedTerms(text: string): string[] {
  const words = text.split(/\s+/)
  return words.flatMap((word, i) => {
    const term = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9+#]+$/g, '').replace(/['’]s$/, '')
    if (term.length < 2 || !/[A-Za-z]/.test(term)) return []
    const inner = /[A-Z]/.test(term.slice(1)) || (/\d/.test(term) && /[A-Z]/.test(term))
    const startsSentence = i === 0 || /[.!?:]$/.test(words[i - 1])
    return inner || (/^[A-Z]/.test(term) && !startsSentence) ? [term] : []
  })
}

/** The first thing in a bullet that its own entry (numbers) or the rest of
 *  About Me (named tools) doesn't contain, or null when all of it checks out. */
export function unsupported(text: string, entryText: string, allText: string): string | null {
  const known = new Set(numbersIn(entryText))
  const badNumber = numbersIn(text).find(n => !known.has(n))
  if (badNumber) return badNumber
  const haystack = ` ${norm(allText)} `
  const badTerm = namedTerms(text).find(term =>
    term.split(/[/-]/).some(part => {
      const t = norm(part)
      if (t.length < 2) return false
      return !haystack.includes(` ${t} `) && !haystack.includes(` ${t.replace(/s$/, '')} `) && !haystack.includes(` ${t}s `)
    })
  )
  return badTerm ?? null
}

function usableText(about: AboutMe): string {
  return [
    about.school, about.degree, about.educationLines.join(' '), about.coursework.join(', '),
    ...about.skills.map(s => `${s.group}: ${s.items.join(', ')}`),
    ...about.entries.map(e => [e.name, e.role, e.place, ...e.facts].join('\n')),
  ].join('\n')
}

function cleanBullet(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/^[-•*]\s*/, '').replace(/\s*[—–]\s*/g, ', ').replace(/\.$/, '').trim()
}

const SECTION_ORDER: Record<ResumeTrack, EntrySection[]> = {
  engineering: ['projects', 'experience', 'leadership'],
  consulting: ['experience', 'projects', 'leadership'],
  sales: ['experience', 'leadership', 'projects'],
}

export function sectionOrder(track: ResumeTrack): EntrySection[] {
  return SECTION_ORDER[track]
}

export function assembleResume(
  about: AboutMe,
  draft: ResumeDraft,
  track: ResumeTrack,
  gpaLine = '',
  /** Projects he built from a Tailor idea: these open the Projects section. */
  leadProjects: string[] = []
): { resume: Resume; report: ResumeReport } {
  const removed: string[] = []
  const allText = usableText(about)

  const skillIndex = new Map(about.skills.flatMap(g => g.items.map(i => [norm(i), i] as const)))
  const seen = new Set<string>()
  const skills = draft.skills
    .map(g => ({
      group: g.group.replace(/:$/, '').trim(),
      items: g.items.flatMap(item => {
        const key = norm(item)
        const own = skillIndex.get(key)
        if (!own) removed.push(`Skill "${item}" is not in About Me`)
        if (!own || seen.has(key)) return []
        seen.add(key)
        return [own]
      }),
    }))
    .filter(g => g.items.length)

  const courses = new Map(about.coursework.map(c => [norm(c), c]))
  const coursework = draft.coursework.flatMap(c => courses.get(norm(c)) ?? [])

  const byName = new Map(about.entries.map(e => [norm(e.name), e]))
  const used = new Set<ProfileEntry>()
  const entries = draft.entries.flatMap((d): ResumeEntry[] => {
    const own = byName.get(norm(d.name))
    if (!own) {
      removed.push(`"${d.name}" is not an entry in About Me`)
      return []
    }
    if (used.has(own)) return []
    used.add(own)
    const entryText = [own.name, own.role, own.place, own.dates, ...own.facts].join('\n')
    const bullets = d.bullets.map(cleanBullet).filter(Boolean).filter(b => {
      const bad = unsupported(b, entryText, allText)
      if (bad) removed.push(`${own.name}: a bullet mentioning "${bad}", which About Me doesn't back up`)
      return !bad
    })
    const { facts: _facts, ...rest } = own
    return bullets.length ? [{ ...rest, bullets }] : []
  })

  const lead = leadProjects.map(norm)
  const rank = (e: ResumeEntry) => (e.section === 'projects' && lead.includes(norm(e.name)) ? 0 : 1)
  entries.sort((a, b) => rank(a) - rank(b))

  const resume: Resume = {
    track,
    name: about.name,
    contact: about.contact,
    school: about.school,
    schoolPlace: about.schoolPlace,
    degree: about.degree,
    graduation: about.graduation,
    educationLines: about.educationLines,
    gpaLine: gpaLine.trim(),
    coursework,
    skills,
    entries,
  }
  return { resume, report: { matched: draft.matched, gaps: draft.gaps, removed, trimmed: 0 } }
}

/** Takes out the least important bullet (last of the longest entry), or once
 *  every entry is down to one bullet, the last entry. */
export function trimOne(r: Resume): Resume {
  const counts = r.entries.map(e => e.bullets.length)
  const most = Math.max(...counts)
  if (most <= 1) return { ...r, entries: r.entries.slice(0, -1) }
  const at = counts.lastIndexOf(most)
  return { ...r, entries: r.entries.map((e, i) => (i === at ? { ...e, bullets: e.bullets.slice(0, -1) } : e)) }
}

/** "StephenOnochie-WestMonroe.pdf". A second card at the same company gets -2. */
export function resumeFileName(company: string, taken: string[] = []): string {
  const name = company
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N} ]+/gu, '')
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w[0].toUpperCase() + w.slice(1))
    .join('')
    .slice(0, 60)
  const base = `StephenOnochie-${name || 'Resume'}`
  const used = new Set(taken.map(t => t.toLowerCase()))
  let label = `${base}.pdf`
  for (let n = 2; used.has(label.toLowerCase()); n++) label = `${base}-${n}.pdf`
  return label
}
