-- DECA — Sales Management and Leadership exam tutor (/apps/deca).
-- One row per finished practice session. answers holds every question asked
-- ({q, choice, correct, ms}) so the review and "redo my misses" deck can be
-- rebuilt from history without a separate table.

create table if not exists public.deca_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  mode text not null default 'mixed' check (mode in ('mixed', 'misses')),
  score integer not null default 0,
  answered integer not null default 0,
  correct integer not null default 0,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists deca_quiz_attempts_user_idx
  on public.deca_quiz_attempts (user_id, finished_at desc);

alter table public.deca_quiz_attempts enable row level security;

create policy "Users can manage their own DECA attempts"
  on public.deca_quiz_attempts
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
