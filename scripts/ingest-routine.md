# Internship Ingestion Routine — setup & prompt

The automated discovery half of the Internship Tracker runs as a **Claude Code
Routine** (cloud, scheduled) that fetches public internship sources, classifies
them to Stephen's profile, and POSTs them to the ingestion API on the site. All
dedupe state lives in Supabase, so each stateless run holds no memory.

This file is version-controlled so the prompt and setup steps don't drift. The
routine itself is created manually at **claude.ai/code/routines** (it cannot be
created from the repo).

---

## Site-side pieces (already built)

| Piece | Path |
|---|---|
| Ingest endpoint | `app/api/internship/ingest/route.ts` (`POST`) |
| Targets endpoint | `app/api/internship/ingest/targets/route.ts` (`GET`) |
| Config endpoint (serves the prompt) | `app/api/internship/ingest/config/route.ts` (`GET`) |
| Automation tab API (owner-only) | `app/api/internship/automation/route.ts` |
| Fetch/normalize script | `scripts/ingest-sources.ts` |
| Targets table + columns | `supabase/migrations/20260627000000_internship_ingestion.sql` |
| Digest fold-in | `lib/internship/digest.ts` (Newly discovered + Lane 1 pounce) |

### Server env vars (set in Vercel + `.env.local`)
- `INGEST_SECRET` — legacy bearer for the ingest routes; superseded by the key generated in the Automation tab (optional once that key is in use).
- `INTERNSHIP_USER_ID` — `8c08ce23-f5d6-4f78-9193-ef9191b2975c` (rows are stamped with this).
- `INGEST_ACTIVE_SEASON` — `summer_2027` (candidates with a different season are rejected).

---

## The routine (already created)

Created via the `/schedule` skill as a remote cloud routine:

- **Routine ID:** `trig_0179ApZ9ED79xq4yntWe8hkY`
  (manage: https://claude.ai/code/routines/trig_0179ApZ9ED79xq4yntWe8hkY)
- **Repo:** `Stephen-Onochie`
- **Cron:** `CRON_TZ=America/Indianapolis 0 8,18 * * *` = **08:00 / 18:00 Indiana**
  year-round (DST-proof).
- **Model:** `claude-sonnet-4-6`.
- The routine's prompt carries only its key; see "Routine prompt" below. Network access is open by default;
  no allowlist needed.

### Daily proof-of-life email
The ingest API sends a personal-website-branded email (to `internship_settings.digest_email`)
whenever the routine posts with `first_run=true`. The routine sets `first_run=true` only on
the day's first scan (08:00 Indiana), so exactly one email arrives per day showing
the run's counts. Reuses `RESEND_API_KEY` + `INTERNSHIP_DIGEST_FROM` (already in prod). Builder:
`lib/internship/ingest-email.ts`. The send is best-effort and never fails ingestion.

### ⚠ Verify before first run
The three community `listings.json` raw URLs in `scripts/ingest-sources.ts` roll
over by cycle and rename. Confirm each still serves the **current Summer 2027**
main list (not off-season / new-grad), and update the constants if needed.
(vanshb03 was still serving Summer 2026 data as of mid-2026.)

---

## Routine prompt

The scraper prompt no longer lives in the routine. It is edited in the tracker's
**Automation** tab (`components/internship/AutomationView.tsx`) and stored in
`internship_automation.prompt`; when that is empty the built-in `DEFAULT_PROMPT`
in `lib/internship/automation.ts` is served.

The routine holds only a short bootstrap prompt (`bootstrapPrompt` in the same
file) carrying its key. Each run it calls
`GET https://www.stephenonochie.com/api/internship/ingest/config` with that key
and follows the `prompt` field of the response.

To set up or rotate: Automation tab → **Generate New Key** → copy the routine
prompt it shows (once) → paste it over the routine's prompt at
https://claude.ai/code/routines/trig_0179ApZ9ED79xq4yntWe8hkY. The routine was
created from the web UI, so agents can't edit it (`update_trigger` refuses
routines an agent didn't create).

Keys: the tab stores only the SHA-256 of the key (`internship_automation.key_hash`).
`authorizeIngest` accepts that key or the legacy `INGEST_SECRET` env var; remove
the env var in Vercel once a scan has run on the new key.

Every ingest POST is logged to `internship_ingest_runs` (shown as Recent Scans in
the tab), including the `failed_sources` the routine passes along.

---

## First run & verification
- First run: `first_run = true`. The API backfills current matches capped at 50; every
  later run is new-only (dedupe handles the rest).
- Confirm rows land as `stage = wishlist`, `created_via = ingestion`, priorities match
  the lane/city matrix, and that duplicates + wrong-season candidates are skipped.
- Newly-discovered rows and Lane 1 deadlines (≤7 days) appear in the next Sunday digest
  (`/api/cron/internship-digest`); the ingest API itself sends no email.

## Adding a LinkedIn search
Paste any `linkedin.com/jobs/search…` URL into `LINKEDIN_SEARCHES` in
`scripts/ingest-sources.ts`. Its keywords, location, distance and every `f_*`
filter are forwarded to LinkedIn's logged-out jobs endpoint (10 results/page,
up to 5 pages, 1.5 s between requests). Results land as `source=board:linkedin`
with canonical `linkedin.com/jobs/view/<id>` URLs. A throttled search shows up in
`failed_sources` and the rest of the run continues. This is the logged-out page
LinkedIn shows anyone, but automated access is against LinkedIn's user
agreement — keep the search list small.

## Adding a company or a new field (Sources tab)
Use the **Sources** tab in the tracker. Each focus area holds LinkedIn search terms
(keywords become `"<term> intern"` US-wide searches, or paste a full LinkedIn search URL),
companies, and hand-browse links. Adding a company auto-detects its public
Greenhouse/Lever/Ashby board (`/api/internship/sources/detect`); companies without one are
kept as manual checks. **Suggest Companies** asks OpenRouter (web search) for more.
The routine pulls everything from `/api/internship/ingest/targets` each run, so the scraper
expands automatically — no code change. Area searches are capped at 8 per run
(round-robin across areas, 2 pages each); pausing an area pauses its companies.
Postings found through an area land tagged with its `focus_area_id`.

Raw SQL still works for untagged targets:
```sql
insert into public.internship_targets (user_id, company, ats_platform, ats_slug)
values ('8c08ce23-f5d6-4f78-9193-ef9191b2975c', 'Company', 'greenhouse', 'slug');
```
