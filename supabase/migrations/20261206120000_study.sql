-- Study — finals study planner (/apps/study).
-- study_topics: what each exam covers. study_objectives: the dated daily plan;
-- an unfinished objective simply stays on the Today list (no cron), so the
-- carry-over is derived from plan_date. study_checks: one row per topic per
-- day it was solved clean from a blank page; two distinct days = ready.
-- study_errors: the running error log.

create table if not exists public.study_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course text not null,
  title text not null,
  source text,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists study_topics_user_course_idx
  on public.study_topics (user_id, course, sort);

alter table public.study_topics enable row level security;

create policy "Users can manage their own study topics"
  on public.study_topics
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.study_objectives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course text not null,
  topic_id uuid references public.study_topics(id) on delete set null,
  kind text not null default 'topic' check (kind in ('topic', 'mixed', 'exam', 'review')),
  plan_date date not null,
  original_date date not null,
  title text not null,
  detail text,
  minutes integer not null default 60,
  steps jsonb not null default '[]'::jsonb,
  sort integer not null default 0,
  done_at timestamptz,
  done_date date,
  score integer check (score between 0 and 100),
  created_at timestamptz not null default now()
);

create index if not exists study_objectives_user_date_idx
  on public.study_objectives (user_id, plan_date, sort);

alter table public.study_objectives enable row level security;

create policy "Users can manage their own study objectives"
  on public.study_objectives
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.study_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid not null references public.study_topics(id) on delete cascade,
  check_date date not null,
  clean boolean not null,
  created_at timestamptz not null default now(),
  unique (topic_id, check_date)
);

alter table public.study_checks enable row level security;

create policy "Users can manage their own study checks"
  on public.study_checks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.study_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course text not null,
  topic_id uuid references public.study_topics(id) on delete set null,
  note text not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists study_errors_user_created_idx
  on public.study_errors (user_id, created_at desc);

alter table public.study_errors enable row level security;

create policy "Users can manage their own study errors"
  on public.study_errors
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
