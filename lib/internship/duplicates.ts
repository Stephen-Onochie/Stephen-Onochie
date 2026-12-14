import type { Application } from '@/types/internship'
import { STAGES } from '@/types/internship'
import { APPLIED_OR_LATER } from '@/lib/internship/supabase'
import { normalizeUrl, normCity, normCompany, normTitle } from '@/lib/internship/ingest'

// Display-only: ingestion's dedupeKeys/normalizeUrl are persisted in
// internship_seen_keys, so the board's looser matching lives here instead.

export interface DuplicateInfo {
  /** Stable id for the Tier B group (smallest member id), for sorting neighbours together. */
  groupId: string
  /** Other cards that are the same posting (Tier A group size minus one). */
  sameCount: number
  /** Other cards in the Tier B group outside this card's Tier A group. */
  otherLocationCount: number
  /** Furthest stage any OTHER card in the Tier B group reached: applied/oa/interview/offer beat closed beats wishlist. */
  elsewhere: 'active' | 'closed' | null
  /** Ids of every other card in the Tier B group, same-posting ones first. */
  relatedIds: string[]
}

export type DupeTone = 'alert' | 'warn' | 'muted'

export interface DuplicateBadge {
  label: string
  tone: DupeTone
  title: string
}

// Six live cards had "DUPE" typed onto the company by hand.
const TRAILING_DUPE = /\s*\bdupe\b\s*$/i

const TRACKING_PARAMS = new Set(['gclid', 'fbclid', 'ref', 'src', 'source', 'trk', 'refid', 'trackingid'])

// A shared link is not proof on its own: generic listing pages (spacejobs.now)
// carry many jobs, so link matches also need overlapping titles.
const MIN_LINK_JACCARD = 0.5

// Comparing against a few representatives keeps a big listing-page bucket O(n).
const LINK_REPS = 8

export function dupeCompany(company: string | null | undefined): string {
  return normCompany((company ?? '').replace(TRAILING_DUPE, ''))
}

/** Like normalizeUrl, but keeps the query: IBM and many portals put the job id there. */
export function linkKey(url: string | null | undefined): string {
  const trimmed = (url ?? '').trim()
  if (!trimmed) return ''
  let u: URL
  try {
    u = new URL(trimmed)
  } catch {
    return ''
  }
  if (/(^|\.)linkedin\.com$/i.test(u.hostname)) return normalizeUrl(trimmed)
  const kept = Array.from(u.searchParams.entries())
    .filter(([name]) => {
      const n = name.toLowerCase()
      return !n.startsWith('utm_') && !TRACKING_PARAMS.has(n)
    })
    .sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0))
  const query = new URLSearchParams(kept).toString()
  // Protocol is left out so http and https copies of one link still match.
  const path = u.pathname.replace(/\/+$/, '')
  return `${u.host.toLowerCase()}${path}${query ? `?${query}` : ''}`
}

function tokenize(title: string): Set<string> {
  return new Set(title.split(' ').filter(Boolean))
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  a.forEach(t => {
    if (b.has(t)) shared++
  })
  return shared / (a.size + b.size - shared)
}

class UnionFind {
  parent: number[]
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i)
  }
  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]]
      i = this.parent[i]
    }
    return i
  }
  union(a: number, b: number) {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra !== rb) this.parent[rb] = ra
  }
  clone(): UnionFind {
    const c = new UnionFind(0)
    c.parent = this.parent.slice()
    return c
  }
}

export function findDuplicates(apps: Application[]): Map<string, DuplicateInfo> {
  const n = apps.length
  const companies = apps.map(a => dupeCompany(a.company))
  const titles = apps.map(a => normTitle(a.role_title ?? ''))
  const eligible = apps.map((_, i) => !!companies[i] && !!titles[i])
  const tokens: (Set<string> | null)[] = new Array(n).fill(null)

  const same = new UnionFind(n)
  const byIdentity = new Map<string, number>()
  const byLink = new Map<string, number[]>()
  for (let i = 0; i < n; i++) {
    if (!eligible[i]) continue
    const identity = `${companies[i]}|${titles[i]}|${normCity(apps[i].location)}`
    const first = byIdentity.get(identity)
    if (first === undefined) byIdentity.set(identity, i)
    else same.union(first, i)

    const link = linkKey(apps[i].job_url)
    if (!link) continue
    const mine = (tokens[i] = tokenize(titles[i]))
    const bucket = `${companies[i]}|${link}`
    const reps = byLink.get(bucket)
    if (!reps) {
      byLink.set(bucket, [i])
      continue
    }
    for (const r of reps) {
      if (jaccard(tokens[r]!, mine) >= MIN_LINK_JACCARD) same.union(r, i)
    }
    if (reps.length < LINK_REPS) reps.push(i)
  }

  const role = same.clone()
  const byRole = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    if (!eligible[i]) continue
    const key = `${companies[i]}|${titles[i]}`
    const first = byRole.get(key)
    if (first === undefined) byRole.set(key, i)
    else role.union(first, i)
  }

  const groups = new Map<number, number[]>()
  for (let i = 0; i < n; i++) {
    if (!eligible[i]) continue
    const root = role.find(i)
    const members = groups.get(root)
    if (members) members.push(i)
    else groups.set(root, [i])
  }

  const out = new Map<string, DuplicateInfo>()
  groups.forEach(members => {
    if (members.length < 2) return
    let groupId = apps[members[0]].id
    let activeCount = 0
    let closedCount = 0
    const postings = new Map<number, number[]>()
    for (const i of members) {
      const app = apps[i]
      if (app.id < groupId) groupId = app.id
      if (APPLIED_OR_LATER.includes(app.stage)) activeCount++
      else if (app.stage === 'closed') closedCount++
      const root = same.find(i)
      const posting = postings.get(root)
      if (posting) posting.push(i)
      else postings.set(root, [i])
    }
    for (const i of members) {
      const app = apps[i]
      const mine = postings.get(same.find(i))!
      const related: string[] = []
      for (const j of mine) if (j !== i) related.push(apps[j].id)
      postings.forEach(posting => {
        if (posting === mine) return
        for (const j of posting) related.push(apps[j].id)
      })
      const otherActive = activeCount - (APPLIED_OR_LATER.includes(app.stage) ? 1 : 0)
      const otherClosed = closedCount - (app.stage === 'closed' ? 1 : 0)
      out.set(app.id, {
        groupId,
        sameCount: mine.length - 1,
        otherLocationCount: members.length - mine.length,
        elsewhere: otherActive > 0 ? 'active' : otherClosed > 0 ? 'closed' : null,
        relatedIds: related,
      })
    }
  })
  return out
}

export function duplicateBadge(app: Application, info: DuplicateInfo | undefined): DuplicateBadge | undefined {
  if (!info) return undefined
  const wishlist = app.stage === 'wishlist'
  if (wishlist && info.elsewhere === 'active') {
    return { label: 'Applied already', tone: 'alert', title: 'You already have a card for this role in Applied or later.' }
  }
  if (info.sameCount > 0) {
    const count = info.sameCount + 1
    return { label: `Dupe ×${count}`, tone: 'warn', title: `${count} cards are this same posting.` }
  }
  if (wishlist && info.elsewhere === 'closed') {
    return { label: 'Closed before', tone: 'muted', title: 'You closed a card for this role before.' }
  }
  if (info.otherLocationCount > 0) {
    const count = info.otherLocationCount + 1
    return { label: `${count} locations`, tone: 'muted', title: `Same role posted in ${count} locations.` }
  }
  return undefined
}

/** The Duplicates filter's order: each group together, then by stage, then the original card first. */
export function sortByDuplicateGroup(apps: Application[], duplicates: Map<string, DuplicateInfo>): Application[] {
  const stageIndex = new Map(STAGES.map((s, i) => [s, i]))
  return apps
    .filter(a => duplicates.has(a.id))
    .sort((a, b) => {
      const ga = duplicates.get(a.id)!.groupId
      const gb = duplicates.get(b.id)!.groupId
      if (ga !== gb) return ga < gb ? -1 : 1
      const sa = stageIndex.get(a.stage)! - stageIndex.get(b.stage)!
      if (sa !== 0) return sa
      return Date.parse(a.created_at) - Date.parse(b.created_at)
    })
}
