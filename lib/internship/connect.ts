import type { Application, Contact } from '@/types/internship'

/** LinkedIn cuts connection notes at 300; staying under leaves room for a small edit. */
export const NOTE_MAX = 270
export const LINKEDIN_NOTE_LIMIT = 300
export const NAME_BLANK = '[first name]'

type Job = Pick<Application, 'company' | 'role_title' | 'applied_at'>

/** Contacts whose name isn't known yet ("Sam's roommate (name TBD)") get the blank. */
export function firstName(name: string | null | undefined): string {
  const n = (name ?? '').trim()
  if (!n || /\bTBD\b|['’]s\s/i.test(n)) return NAME_BLANK
  return n.replace(/^(dr|prof|professor|mr|mrs|ms)\.?\s+/i, '').split(/\s+/)[0]
}

const INTERN = /\b(intern(ship)?|co-?op)\b/i
const ONLY_INTERN = /^(intern(ship)?|co-?op)$/i
const SEASON = '(?:spring|summer|fall|winter|january|february|march|april|may|june|july|august|september)'

/** The title as he'd say it: no years, seasons, brackets or req numbers. */
function sayTitle(title: string): string {
  return title
    .replace(/[([{][^)\]}]*[)\]}]?/g, ' ')
    .replace(new RegExp(`\\b(?:${SEASON}\\s+)?20\\d\\d\\b(?:\\s+${SEASON}\\b)?`, 'gi'), ' ')
    .replace(new RegExp(`\\b${SEASON}\\b(?=\\s*(?:intern|co-?op|$))`, 'gi'), ' ')
    .replace(/[^\p{L}\p{N}&+#.,/|:;'’ –—-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;|:–—-]+|[\s,;|:–—-]+$/g, '')
}

/** Ways to name the job, longest first, ending with none at all. */
function* roleNames(title: string): Generator<string> {
  const phrase = (t: string) => (/\b(internship|co-?op|program|role)$/i.test(t) ? `the ${t}` : `the ${t} role`)
  const full = sayTitle(title)
  const parts = full.split(/\s*[,;|:]\s*|\s+[–—-]\s+/).filter(Boolean)
  if (parts.length === 0) return yield 'an internship'

  // "Intern, Central Sales" is said "Central Sales Intern".
  const flipped = parts.length > 1 && ONLY_INTERN.test(parts[0])
  if (!flipped && parts.length <= 2) yield phrase(full)
  const named = parts.find(p => INTERN.test(p)) ?? parts[0]
  const lead = flipped ? `${parts[1]} ${parts[0]}` : named
  yield phrase(lead)
  // Dropped from the front: the kind of work sits next to "Intern".
  const words = lead.split(' ')
  for (let n = 1; n <= words.length - 2; n++) {
    const rest = words.slice(n).join(' ')
    if (!/^(&|\+|and|of|for|in|the|to)\s/i.test(rest)) yield phrase(rest)
  }
  yield 'an internship'
}

function fit(job: Job, write: (role: string, company: string) => string): string {
  const company = job.company.replace(/\s*\(.*?\)/g, '').trim() || job.company.trim()
  for (const role of roleNames(job.role_title)) {
    const note = write(role, company)
    if (note.length <= NOTE_MAX) return note
  }
  const room = NOTE_MAX - write('an internship', '').length
  return write('an internship', company.slice(0, Math.max(0, room)).trim())
}

/** A referral ask to someone he already knows. */
export function referralNote(job: Job, contact: Pick<Contact, 'name'>): string {
  const name = firstName(contact.name).slice(0, 20)
  const verb = job.applied_at ? 'I just applied for' : "I'm applying for"
  return fit(job, (role, company) =>
    `Hi ${name}, hope you're doing well! ${verb} ${role} at ${company}. Would you be open to referring me, or pointing me to someone on the team for a 10-minute chat? Happy to send my resume. Thanks either way! - Stephen`
  )
}

/** A connection request to someone he hasn't met. */
export function introNote(job: Job, contact?: Pick<Contact, 'name'>): string {
  const name = firstName(contact?.name).slice(0, 20)
  const verb = job.applied_at ? 'who just applied for' : 'applying for'
  return fit(job, (role, company) =>
    `Hi ${name}, I'm a Computer Engineering sophomore at Purdue ${verb} ${role} at ${company}. I'd love to hear how you got there and what the team looks for. Open to a 10-minute chat? Thanks! - Stephen`
  )
}

/** Cold and not yet answered: an introduction fits better than a referral ask. */
export function isStranger(contact: Pick<Contact, 'source' | 'pipeline_state'>): boolean {
  return contact.source === 'cold' && contact.pipeline_state === 'contacted'
}

export function linkedinPeopleSearch(...keywords: string[]): string {
  return `https://www.linkedin.com/search/results/people/?${new URLSearchParams({ keywords: keywords.join(' ') })}`
}

/** The saved profile, or null when the field is blank or isn't a LinkedIn address. */
export function linkedinProfile(raw: string | null | undefined): string | null {
  const t = (raw ?? '').trim()
  if (!t) return null
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    return /(^|\.)linkedin\.com$/i.test(u.hostname) ? u.toString() : null
  } catch {
    return null
  }
}
