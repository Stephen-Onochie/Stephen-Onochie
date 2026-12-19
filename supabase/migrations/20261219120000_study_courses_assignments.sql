-- Study becomes the school module: courses and assignments live in the
-- database instead of lib/study/courses.ts, so a new course needs no deploy.
-- study_courses replaces Notion's Class/Org list (kind 'org' covers RA and
-- clubs). study_assignments replaces Notion's assignments database: due_at is
-- the hard deadline, target_date the day Stephen means to do it (Notion's
-- "Early Due Date"), opens_at when it becomes available.
-- The older study tables keep a free-text `course`, which now holds a slug.

create table if not exists public.study_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  code text not null,
  name text not null,
  term text,
  kind text not null default 'course' check (kind in ('course', 'org')),
  color text not null default '#C9A84C',
  instructor text,
  links jsonb not null default '[]'::jsonb,
  rules text,
  -- {"groups":[{"key","label","points","drop_lowest"}],"scale":[{"letter","min"}],"target":"A"}
  grading jsonb,
  -- none: no feature may generate course content. planning: schedules only. open: anything.
  ai_policy text not null default 'planning' check (ai_policy in ('none', 'planning', 'open')),
  sort integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, slug)
);

alter table public.study_courses enable row level security;

create policy "Users can manage their own study courses"
  on public.study_courses
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.study_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course text not null,
  title text not null,
  kind text not null default 'homework'
    check (kind in ('quiz', 'exam', 'homework', 'project', 'reading', 'task', 'other')),
  grade_group text,
  opens_at timestamptz,
  due_at timestamptz,
  target_date date,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done', 'skipped')),
  points_possible numeric check (points_possible is null or points_possible >= 0),
  points_earned numeric check (points_earned is null or points_earned >= 0),
  minutes integer,
  notes text,
  link text check (link is null or link ~ '^https?://'),
  sort integer not null default 0,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, course) references public.study_courses (user_id, slug)
    on update cascade on delete cascade
);

create index if not exists study_assignments_user_due_idx
  on public.study_assignments (user_id, status, due_at);

alter table public.study_assignments enable row level security;

create policy "Users can manage their own study assignments"
  on public.study_assignments
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.study_assignments_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists study_assignments_touch on public.study_assignments;
create trigger study_assignments_touch
  before update on public.study_assignments
  for each row execute function public.study_assignments_touch();
