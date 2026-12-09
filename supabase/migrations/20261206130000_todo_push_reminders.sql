-- Due reminders that arrive with the tab closed: one row per browser that
-- opted in to Web Push, and a stamp so each due time reminds once.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users can manage their own push_subscriptions" on public.push_subscriptions;
create policy "Users can manage their own push_subscriptions"
  on public.push_subscriptions for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Set when the reminder for the current due_at went out. A task moved to a
-- later time has reminded_at < due_at again and reminds again.
alter table public.todos add column if not exists reminded_at timestamptz;
