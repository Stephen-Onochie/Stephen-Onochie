-- Internship Tracker — "already seen" list for the ingestion scan.
-- Holds the dedupe keys (lib/internship/ingest.ts dedupeKeys) of every posting
-- the scan has inserted, so expired rows can be deleted from
-- internship_applications without the scan re-adding them.
-- Service-role only: RLS on with no policies.

create table if not exists public.internship_seen_keys (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.internship_seen_keys enable row level security;
