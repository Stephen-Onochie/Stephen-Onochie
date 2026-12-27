import type { Application, Contact } from '@/types/internship'
import { easternDateStr } from '@/lib/dates'
import { hoursSincePosted } from './expiry'
import { normCompany } from './ingest'
import { isLikelyIneligible } from './posting-text'

/** The daily mix has two kinds; the resume type is chosen per posting by Tailor. */
export type QueueTrack = 'engineering' | 'sales'

const SALES_TITLE =
  /\b(sales|sdr|bdr|business development|account (executive|manager|management)|solutions? (engineer\w*|consult\w*|architect)|customer success|pre-?sales|partnerships?|revenue|go[- ]to[- ]market|gtm|field application|consult(ing|ant))\b/i

/** Which half of the daily mix a posting counts toward. `salesAreaIds` are the focus areas that are sales. */
export function trackOf(app: Pick<Application, 'role_title' | 'focus_area_id'>, salesAreaIds: Set<string>): QueueTrack {
  if (app.focus_area_id && salesAreaIds.has(app.focus_area_id)) return 'sales'
  return SALES_TITLE.test(app.role_title) ? 'sales' : 'engineering'
}

/** Contacts by company, matched on whole words so "Oracle" finds "Oracle America". */
export function warmContacts(apps: Application[], contacts: Contact[]): Map<string, Contact[]> {
  const people = contacts.flatMap(c => {
    const company = normCompany(c.company ?? '')
    return company.length >= 2 ? [{ contact: c, company }] : []
  })
  const byCompany = new Map<string, Contact[]>()
  const out = new Map<string, Contact[]>()
  for (const a of apps) {
    const company = normCompany(a.company)
    if (!company) continue
    let known = byCompany.get(company)
    if (!known) {
      known = people
        .filter(p => p.company === company || `${company} `.startsWith(`${p.company} `) || `${p.company} `.startsWith(`${company} `))
        .map(p => p.contact)
      byCompany.set(company, known)
    }
    if (known.length) out.set(a.id, known)
  }
  return out
}

export interface QueuePick {
  app: Application
  track: QueueTrack
  reasons: string[]
}

export interface TodayQueue {
  picks: QueuePick[]
  target: number
  /** Applications already stamped today. */
  done: number
  /** Unapplied sales postings on the board, to explain a short sales list. */
  salesAvailable: number
  /** Skipped because the posting says a sophomore can't apply. */
  ineligible: number
}

function score(a: Application, warm: boolean, now: Date): { points: number; reasons: string[] } {
  const reasons: string[] = []
  let points = 0
  if (warm) {
    points += 5
    reasons.push('You know someone here')
  }
  const days = hoursSincePosted(a, now) / 24
  if (days <= 7) {
    points += days <= 2 ? 4 : 3
    reasons.push(days <= 2 ? 'Posted in the last 2 days' : 'Posted this week')
  }
  if (a.deadline) {
    const left = (Date.parse(a.deadline) - now.getTime()) / 86_400_000
    if (left >= 0 && left <= 7) {
      points += 3
      reasons.push('Closes this week')
    }
  }
  if (a.lane === 'lane1_program') {
    points += 3
    reasons.push('Underclassman program')
  }
  if (a.priority === 'high') points += 3
  else if (a.priority === 'medium') points += 1
  if (a.city_tag === 'indy') reasons.push('Indianapolis area')
  return { points, reasons }
}

/** The day's applications: the mix he set, best first, one per company. `apps`
 *  is the live (non-expired) list. A short track is topped up from the other. */
export function buildTodayQueue({
  apps,
  contacts,
  salesAreaIds,
  mix,
  skipIds = new Set(),
  now = new Date(),
}: {
  apps: Application[]
  contacts: Contact[]
  salesAreaIds: Set<string>
  mix: { engineering: number; sales: number }
  /** Cards that are copies of one he already applied to. */
  skipIds?: Set<string>
  now?: Date
}): TodayQueue {
  const today = easternDateStr(now)
  const doneToday = { engineering: 0, sales: 0 }
  for (const a of apps) {
    if (a.applied_at && easternDateStr(new Date(a.applied_at)) === today) doneToday[trackOf(a, salesAreaIds)]++
  }

  const warm = warmContacts(apps, contacts)
  const ranked: Record<QueueTrack, (QueuePick & { points: number })[]> = { engineering: [], sales: [] }
  let ineligible = 0
  for (const a of apps) {
    if (a.stage !== 'wishlist' || skipIds.has(a.id)) continue
    if (a.deadline && Date.parse(a.deadline) < now.getTime()) continue
    if (isLikelyIneligible(a.eligibility_flags)) {
      ineligible++
      continue
    }
    const track = trackOf(a, salesAreaIds)
    ranked[track].push({ app: a, track, ...score(a, warm.has(a.id), now) })
  }
  for (const list of Object.values(ranked)) {
    list.sort((x, y) => y.points - x.points || hoursSincePosted(x.app, now) - hoursSincePosted(y.app, now))
  }

  const companies = new Set<string>()
  const take = (track: QueueTrack, n: number): QueuePick[] => {
    const out: QueuePick[] = []
    for (const { points: _points, ...pick } of ranked[track]) {
      if (out.length >= n) break
      const company = normCompany(pick.app.company)
      if (companies.has(company)) continue
      companies.add(company)
      out.push(pick)
    }
    return out
  }

  const target = mix.engineering + mix.sales
  const done = doneToday.engineering + doneToday.sales
  const room = Math.max(0, target - done)
  const sales = take('sales', Math.min(room, Math.max(0, mix.sales - doneToday.sales)))
  const engineering = take('engineering', room - sales.length)
  const extra = take('sales', room - sales.length - engineering.length)

  return {
    picks: [...engineering, ...sales, ...extra],
    target,
    done,
    salesAvailable: ranked.sales.length,
    ineligible,
  }
}

/** A referral ask for him to send himself. */
export function referralAsk(app: Pick<Application, 'company' | 'role_title' | 'job_url'>, contact: Pick<Contact, 'name'>): string {
  const first = contact.name.trim().split(/\s+/)[0]
  return `Hi ${first}, hope you're doing well! I'm about to apply for the ${app.role_title} role at ${app.company}${
    app.job_url ? ` (${app.job_url})` : ''
  }. Would you be open to referring me, or pointing me to someone on the team I could talk to for 10 minutes? I can send my resume and a short blurb to make it easy. Thanks either way! - Stephen`
}
