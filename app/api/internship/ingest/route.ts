import { NextResponse, after } from 'next/server'
import { Resend } from 'resend'
import { createAdminClient } from '@/lib/supabase/admin'
import { checkPostings } from '@/lib/internship/posting'
import { authorizeIngest } from '@/lib/internship/automation'
import { dedupeKeys, computePriority } from '@/lib/internship/ingest'
import { isOutsideUS } from '@/lib/internship/location'
import { buildIngestEmail } from '@/lib/internship/ingest-email'
import { daysUntil } from '@/lib/internship/dates'
import { isPostingTooOld, isExpired, DEFAULT_EXPIRY_DAYS } from '@/lib/internship/expiry'
import type {
  IngestRequest,
  IngestResponse,
  IngestCandidate,
  CityTag,
  Lane,
  RoleType,
  Application,
} from '@/types/internship'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const INSERT_CAP = 50
// The routine may split one scan across several POSTs; the cap is per scan,
// so inserts from the last few minutes count against it.
const RUN_WINDOW_MS = 15 * 60_000
const PAGE = 1000
// Expired scan cards beyond the newest few are deleted after every scan; their
// keys stay in internship_seen_keys so they are never re-added.
const EXPIRED_KEEP = 50

type Admin = ReturnType<typeof createAdminClient>

/** Every row of a user-scoped query, paging past PostgREST's 1000-row limit. */
async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const all: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    all.push(...(data ?? []))
    if ((data ?? []).length < PAGE) return all
  }
}

type ExpiryRow = Pick<
  Application,
  'id' | 'stage' | 'expiry_kept' | 'expiry_cleared_at' | 'scraped_at' | 'posted_at' | 'created_at'
>

async function pruneExpired(supabase: Admin, userId: string, now: Date): Promise<number> {
  const { data: settings } = await supabase
    .from('internship_settings')
    .select('expiry_days')
    .eq('user_id', userId)
    .maybeSingle()
  const expiryDays = settings?.expiry_days ?? DEFAULT_EXPIRY_DAYS
  const rows = await fetchAll<ExpiryRow>((from, to) =>
    supabase
      .from('internship_applications')
      .select('id, stage, expiry_kept, expiry_cleared_at, scraped_at, posted_at, created_at')
      .eq('user_id', userId)
      .eq('stage', 'wishlist')
      .eq('created_via', 'ingestion')
      .order('id', { ascending: true })
      .range(from, to)
  )
  const surplus = rows
    .filter(r => isExpired(r as Application, expiryDays, now))
    .sort((a, b) => (b.scraped_at ?? '').localeCompare(a.scraped_at ?? ''))
    .slice(EXPIRED_KEEP)
    .map(r => r.id)
  for (let i = 0; i < surplus.length; i += 200) {
    const { error } = await supabase.from('internship_applications').delete().in('id', surplus.slice(i, i + 200))
    if (error) throw new Error(error.message)
  }
  return surplus.length
}

// Ingestion endpoint for the scheduled Claude routine. Authenticates with a
// shared bearer secret and writes via the service-role client (bypassing RLS),
// stamping every row with INTERNSHIP_USER_ID. Dedupe state lives entirely here
// so the stateless routine never needs memory.
export async function POST(req: Request) {
  const auth = await authorizeIngest(req)
  if (!auth.ok) return auth.response
  const { userId, supabase } = auth
  const activeSeason = process.env.INGEST_ACTIVE_SEASON ?? 'summer_2027'

  let body: IngestRequest
  try {
    body = (await req.json()) as IngestRequest
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const candidates = Array.isArray(body.candidates) ? body.candidates : []

  // 1) Season guard — drop anything not for the active cycle.
  let skippedSeason = 0
  const inSeason = candidates.filter(c => {
    if ((c.season ?? activeSeason) === activeSeason) return true
    skippedSeason++
    return false
  })

  // 2) Freshness guard — only postings from the last month. Undated postings
  // pass (the source didn't say), and age off later by their scrape date.
  const now = new Date()
  let skippedStale = 0
  const fromLastMonth = inSeason.filter(c => {
    if (!isPostingTooOld(c.posted_at, now)) return true
    skippedStale++
    return false
  })

  // 3) Country guard, ahead of the cap so foreign postings never use up its
  // spots. Their keys aren't recorded, so turning the switch off lets them in.
  const { data: scanSettings } = await supabase
    .from('internship_settings')
    .select('us_only')
    .eq('user_id', userId)
    .maybeSingle()
  const usOnly = scanSettings?.us_only ?? true
  let skippedNonUs = 0
  const recent = fromLastMonth.filter(c => {
    if (!usOnly || !isOutsideUS(c.location)) return true
    skippedNonUs++
    return false
  })

  // 4) Dedupe — against existing rows AND within the batch.
  // Existing rows AND the keys of postings deleted since (expired and pruned).
  type KeyRow = { job_url: string | null; company: string; role_title: string; location: string | null }
  let existingRows: KeyRow[]
  let seenRows: { key: string }[]
  try {
    ;[existingRows, seenRows] = await Promise.all([
      fetchAll<KeyRow>((from, to) =>
        supabase
          .from('internship_applications')
          .select('job_url, company, role_title, location')
          .eq('user_id', userId)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAll<{ key: string }>((from, to) =>
        supabase
          .from('internship_seen_keys')
          .select('key')
          .eq('user_id', userId)
          .order('key', { ascending: true })
          .range(from, to)
      ),
    ])
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }

  const seen = new Set<string>(seenRows.map(r => r.key))
  for (const r of existingRows) for (const k of dedupeKeys(r)) seen.add(k)

  let skippedDuplicates = 0
  const fresh: IngestCandidate[] = []
  for (const c of recent) {
    if (!c.company || !c.role_title) {
      skippedDuplicates++ // malformed candidate; count as skipped rather than insert junk
      continue
    }
    const keys = dedupeKeys(c)
    if (keys.some(k => seen.has(k))) {
      skippedDuplicates++
      continue
    }
    keys.forEach(k => seen.add(k))
    fresh.push(c)
  }

  // 5) Cap at 50 per scan, freshest posting first.
  const { count: alreadyThisRun } = await supabase
    .from('internship_applications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('created_via', 'ingestion')
    .gte('created_at', new Date(now.getTime() - RUN_WINDOW_MS).toISOString())
  const room = Math.max(0, INSERT_CAP - (alreadyThisRun ?? 0))
  fresh.sort((a, b) => (b.posted_at ?? '').localeCompare(a.posted_at ?? ''))
  const capped = fresh.length > room
  const toInsert = fresh.slice(0, room)

  // 6) Build rows — compute priority server-side, ignore any sent.
  const { data: areaRows } = await supabase
    .from('internship_focus_areas')
    .select('id, name')
    .eq('user_id', userId)
  const areaIds = new Map((areaRows ?? []).map(a => [String(a.name).toLowerCase(), a.id as string]))

  const scrapedAt = new Date(
    body.run_at && !isNaN(Date.parse(body.run_at)) ? body.run_at : Date.now()
  ).toISOString()
  const rows = toInsert.map(c => {
    const city_tag: CityTag = c.city_tag ?? 'other'
    const lane: Lane = c.lane ?? 'lane2_portal'
    const role_type: RoleType = c.role_type ?? 'swe'
    return {
      user_id: userId,
      company: c.company,
      role_title: c.role_title,
      job_url: c.job_url ?? null,
      location: c.location ?? null,
      city_tag,
      lane,
      role_type,
      stage: 'wishlist' as const,
      priority: computePriority(lane, city_tag),
      is_paid_confirmed: c.is_paid_confirmed ?? false,
      work_auth_flag: c.work_auth_flag ?? false,
      deadline: c.deadline ?? null,
      season: c.season ?? activeSeason,
      source: c.source ?? null,
      focus_area_id: c.focus_area ? areaIds.get(c.focus_area.trim().toLowerCase()) ?? null : null,
      created_via: 'ingestion' as const,
      scraped_at: scrapedAt,
      posted_at: c.posted_at && !isNaN(Date.parse(c.posted_at)) ? new Date(c.posted_at).toISOString() : null,
    }
  })

  let inserted = 0
  if (rows.length > 0) {
    const { data: insertedRows, error: insertErr } = await supabase
      .from('internship_applications')
      .insert(rows)
      .select('id, job_url')
    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 })
    }
    inserted = rows.length
    // Reading 50 postings outlasts the routine's patience, so it runs after the
    // answer is sent. Anything it misses is read when Today's 5 needs it.
    after(async () => {
      await checkPostings(supabase, userId, insertedRows ?? [], { concurrency: 8 }).catch(() => {})
    })
    const keyRows = Array.from(new Set(toInsert.flatMap(c => dedupeKeys(c)))).map(key => ({ user_id: userId, key }))
    const { error: keyErr } = await supabase
      .from('internship_seen_keys')
      .upsert(keyRows, { onConflict: 'user_id,key', ignoreDuplicates: true })
    if (keyErr) {
      return NextResponse.json({ error: keyErr.message }, { status: 500 })
    }
  }

  let pruned = 0
  try {
    pruned = await pruneExpired(supabase, userId, now)
  } catch {
    // Pruning is housekeeping; the next scan retries it.
  }

  // 7) Deadline alerts — Lane 1 programs with a deadline within 7 days.
  const { data: lane1Rows } = await supabase
    .from('internship_applications')
    .select('deadline')
    .eq('user_id', userId)
    .eq('lane', 'lane1_program')
    .not('deadline', 'is', null)
  const deadlineAlerts = (lane1Rows ?? []).filter(r => {
    const d = daysUntil(r.deadline as string)
    return d >= 0 && d <= 7
  }).length

  const response: IngestResponse = {
    inserted,
    skipped_duplicates: skippedDuplicates,
    skipped_season: skippedSeason,
    skipped_stale: skippedStale,
    skipped_non_us: skippedNonUs,
    capped,
    pruned_expired: pruned,
    deadline_alerts: deadlineAlerts,
  }

  // Run log for the Automation tab; never fail ingestion over it.
  const failedSources = Array.isArray(body.failed_sources)
    ? body.failed_sources.map(f => (typeof f === 'string' ? f : JSON.stringify(f)).slice(0, 300)).slice(0, 50)
    : []
  await supabase.from('internship_ingest_runs').insert({
    user_id: userId,
    run_at: scrapedAt,
    candidates: candidates.length,
    inserted,
    skipped_duplicates: skippedDuplicates,
    skipped_season: skippedSeason,
    skipped_stale: skippedStale,
    skipped_non_us: skippedNonUs,
    capped,
    pruned_expired: pruned,
    failed_sources: failedSources,
  })

  // Proof-of-life email — sent only on the day's first scan (routine sets
  // first_run=true on its 08:00 run). Best-effort: never fail ingestion on it.
  if (body.first_run) {
    await sendProofOfLife(supabase, userId, response, body.run_at)
  }

  return NextResponse.json(response)
}

async function sendProofOfLife(
  supabase: Admin,
  userId: string,
  summary: IngestResponse,
  runAt?: string
) {
  try {
    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) return

    const { data: settings } = await supabase
      .from('internship_settings')
      .select('digest_email, email_subscribed')
      .eq('user_id', userId)
      .maybeSingle()
    const to = settings?.digest_email
    if (!to || settings?.email_subscribed === false) return

    const from = process.env.INTERNSHIP_DIGEST_FROM ?? 'Internship Tracker <onboarding@resend.dev>'
    const email = buildIngestEmail(summary, userId, runAt ? new Date(runAt) : new Date())
    await new Resend(apiKey).emails.send({ from, to, subject: email.subject, html: email.html })
  } catch {
    // Swallow — the email is a nicety, not part of the ingestion contract.
  }
}
