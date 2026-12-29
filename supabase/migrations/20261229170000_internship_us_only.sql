-- US-only scans: the ingest API skips postings located outside the US while
-- internship_settings.us_only is on, and the run log counts them.
alter table public.internship_settings
  add column if not exists us_only boolean not null default true;

alter table public.internship_ingest_runs
  add column if not exists skipped_non_us integer not null default 0;
