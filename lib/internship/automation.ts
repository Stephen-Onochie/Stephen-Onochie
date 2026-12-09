// Server-side pieces of the Automation tab: the default scraper prompt, the
// key the Claude routine authenticates with, and the bootstrap prompt that is
// the only thing left to paste into the routine.

import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const SITE_ORIGIN = 'https://www.stephenonochie.com'
export const CONFIG_URL = `${SITE_ORIGIN}/api/internship/ingest/config`
export const INGEST_URL = `${SITE_ORIGIN}/api/internship/ingest`
export const TARGETS_URL = `${SITE_ORIGIN}/api/internship/ingest/targets`

export const MAX_PROMPT_CHARS = 20_000
export const RUN_LOG_LIMIT = 40

export const DEFAULT_PROMPT = `You are the internship ingestion agent for Stephen's tracker. Run autonomously; the session is stateless, so rely only on the steps below and the live APIs. Do not ask questions.

Constants:
  INGEST_KEY      = the key from your startup instructions
  INGEST_API_URL  = ${INGEST_URL}
  TARGETS_API_URL = ${TARGETS_URL}

Steps:
1. GET \${TARGETS_API_URL} with header 'Authorization: Bearer \${INGEST_KEY}' and save the response body to /tmp/targets.json (e.g. curl -s -H 'Authorization: Bearer \${INGEST_KEY}' \${TARGETS_API_URL} > /tmp/targets.json). It is JSON: { targets: [{ company, ats_platform, ats_slug, focus_area }], linkedin_searches: [{ url, focus_area }], github_feeds: [...], focus_areas: [{ name, description }] }. focus_areas are the fields Stephen is exploring (set in the tracker's Sources tab).
2. Run the fetch/normalize script with that file on stdin (a file, not echo, so quotes in area descriptions can't break the shell):
     npx tsx scripts/ingest-sources.ts < /tmp/targets.json
   (If tsx is unavailable, first run: npm i -D tsx --no-save) This prints { postings: [...], failed_sources: [...] } covering the community feeds, the LinkedIn searches (built-in plus the focus-area ones from step 1), and each ATS target's public board. Postings found through a focus area carry a focus_area field.
3. From postings, keep only those that are: an internship, for Summer 2027, and classifiable as one of [swe, embedded, backend, robotics, ml, hardware, product]. EXCEPTION: a posting that carries a focus_area, or plainly fits one of the focus_areas from step 1, is kept if it is an engineering, technical or research internship in that field even when none of those role types fits; use role_type 'other' for those. Drop everything else. Do NOT drop by location or pay. LinkedIn postings (source board:linkedin) usually don't name a season: treat them as Summer 2027 unless the title names a different term (Fall, Spring, Winter, 2026, co-op only).
4. For each kept posting set: company, role_title, job_url, location, city_tag (indy/chicago/austin/remote/other), lane (lane1_program/lane2_portal/lane3_startup), role_type, season='summer_2027', is_paid_confirmed (true only if the posting states paid), work_auth_flag (true if it requires US citizenship/clearance), deadline (only if a hard close is stated), source (carry through the source field from the normalized posting), posted_at (carry through the posting's posted_at exactly as given, or omit when it is null; the API skips anything posted over 30 days ago and the board sorts on it), and focus_area (carry it through when the posting has one; otherwise set it to the matching focus_areas name if the posting clearly belongs to one, else omit). Lane rules: lane1_program if it matches an underclassman program (Salesforce Futureforce, Amazon, Microsoft Explore, Google STEP, NVIDIA Ignite, Meta University, Two Sigma, Duolingo, Pinterest Engage, UberSTAR); else ats:* sources -> lane3_startup, community feed:* and job-board board:* sources -> lane2_portal. city_tag: indy includes Indianapolis/Carmel/Fishers/Zionsville/Columbus IN metro; remote = US-remote; any other US -> other.
5. Determine first_run: run \`TZ=America/Indianapolis date +%H\` to get the current Indiana hour. If it is 08 (the day's first scan), set first_run=true; otherwise set first_run=false. The API sends a daily proof-of-life email only when first_run=true, so it must be true on exactly one run per day (the 08:00 Indiana run).
6. POST all kept postings to \${INGEST_API_URL} in ONE request with the bearer header and JSON body { run_at: <current ISO timestamp>, first_run: <from step 5>, failed_sources: <failed_sources from step 2>, candidates: [...] }. Do NOT send priority; the API computes it. The API inserts at most 50 new postings per scan, freshest first.
7. Read the API JSON response and report: inserted, skipped_duplicates, skipped_season, skipped_stale, capped, pruned_expired, deadline_alerts, and whether first_run was true (so the proof-of-life email fired). Also list any failed_sources from step 2. Do not commit or push anything.`

/** The short prompt that lives in the Claude routine. Everything else is
 *  fetched from the tracker on each run. */
export function bootstrapPrompt(key: string): string {
  return `You are the internship ingestion agent for Stephen's tracker. Run autonomously; do not ask questions.

INGEST_KEY = ${key}

1. Fetch your instructions:
     curl -s -H "Authorization: Bearer \${INGEST_KEY}" ${CONFIG_URL} > /tmp/config.json
2. Read the "prompt" field of /tmp/config.json. It is the current instruction set Stephen keeps in the tracker's Automation tab. Follow it exactly, using INGEST_KEY wherever it calls for the key.
3. If the fetch fails, returns an error, or has no "prompt" field, stop and report that. Do nothing else.`
}

export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

export function generateKey(): { key: string; hash: string; hint: string } {
  const key = `ingk_${randomBytes(32).toString('base64url')}`
  return { key, hash: hashKey(key), hint: key.slice(-4) }
}

function sameString(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

type Admin = ReturnType<typeof createAdminClient>

/** Bearer auth shared by the routine-facing endpoints. Accepts the key
 *  generated in the Automation tab, or the legacy INGEST_SECRET env var so the
 *  routine keeps working until its prompt is switched over. */
export async function authorizeIngest(
  req: Request
): Promise<{ ok: true; userId: string; supabase: Admin } | { ok: false; response: NextResponse }> {
  const userId = process.env.INTERNSHIP_USER_ID
  if (!userId) {
    return { ok: false, response: NextResponse.json({ error: 'Ingest not configured' }, { status: 500 }) }
  }
  const header = req.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  const supabase = createAdminClient()
  if (token) {
    const envSecret = process.env.INGEST_SECRET
    if (envSecret && sameString(token, envSecret)) return { ok: true, userId, supabase }
    const { data } = await supabase
      .from('internship_automation')
      .select('key_hash')
      .eq('user_id', userId)
      .maybeSingle()
    if (data?.key_hash && sameString(hashKey(token), data.key_hash)) return { ok: true, userId, supabase }
  }
  return { ok: false, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
}
