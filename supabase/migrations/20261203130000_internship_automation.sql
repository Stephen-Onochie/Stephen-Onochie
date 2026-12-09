-- Internship Tracker — Automation tab.
-- internship_automation holds the scraper prompt the Claude routine fetches
-- each run, plus the SHA-256 of the routine's key (the key itself is shown
-- once and never stored). internship_ingest_runs logs every ingest POST.
-- Both are service-role only (RLS on, no policies): the owner reads and edits
-- them through app/api/internship/automation.

create table if not exists public.internship_automation (
  user_id uuid primary key references auth.users(id) on delete cascade,
  prompt text,
  prompt_previous text,
  key_hash text,
  key_hint text,
  key_created_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.internship_automation enable row level security;

create table if not exists public.internship_ingest_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  run_at timestamptz,
  candidates integer not null default 0,
  inserted integer not null default 0,
  skipped_duplicates integer not null default 0,
  skipped_season integer not null default 0,
  skipped_stale integer not null default 0,
  capped boolean not null default false,
  pruned_expired integer not null default 0,
  failed_sources text[] not null default '{}'
);

create index if not exists internship_ingest_runs_user_created_idx
  on public.internship_ingest_runs (user_id, created_at desc);

alter table public.internship_ingest_runs enable row level security;
