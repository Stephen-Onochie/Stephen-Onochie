-- Internship tracker upgrade: About Me profile, tailored resumes, email
-- response scanner, posting checks and closing-stage memory.

-- About Me: the one source tailored resumes may draw from.
create table if not exists public.internship_profile (
  user_id uuid primary key references auth.users (id) on delete cascade,
  content text not null default '',
  previous_content text,
  updated_at timestamptz not null default now()
);
alter table public.internship_profile enable row level security;
create policy "Users can manage their own internship profile"
  on public.internship_profile for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Tailored resume settings. The GPA line is typed by the owner; nothing else writes it.
alter table public.internship_settings
  add column if not exists resume_gpa_line text not null default '',
  add column if not exists daily_engineering integer not null default 3 check (daily_engineering between 0 and 20),
  add column if not exists daily_sales integer not null default 2 check (daily_sales between 0 and 20);

alter table public.internship_applications
  add column if not exists resume_version text
    check (resume_version in ('compe', 'data', 'sales', 'tailored', 'other')),
  add column if not exists eligibility_flags text[] not null default '{}',
  add column if not exists eligibility_checked_at timestamptz,
  add column if not exists closed_from text
    check (closed_from in ('wishlist', 'applied', 'oa', 'interview', 'offer'));

-- Posting text is long, so it stays out of the row the board loads thousands of.
create table if not exists public.internship_postings (
  application_id uuid primary key references public.internship_applications (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  content text not null,
  pasted boolean not null default false,
  fetched_at timestamptz not null default now()
);
create index if not exists internship_postings_user on public.internship_postings (user_id);
alter table public.internship_postings enable row level security;
create policy "Users can manage their own internship postings"
  on public.internship_postings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- sync_token lets the OneDrive copy task download one file without a session;
-- it is cleared once the copy is made.
alter table public.internship_documents
  add column if not exists sync_token uuid,
  add column if not exists synced_at timestamptz;
create unique index if not exists internship_documents_sync_token
  on public.internship_documents (sync_token) where sync_token is not null;

-- Remember which stage a card was closed from, so a rejection after an online
-- assessment still counts as having reached it. Moves between open stages are
-- not recorded: cards get dragged to the wrong column and back.
create or replace function public.internship_track_closed_from()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.stage = 'closed' and old.stage <> 'closed' then
    new.closed_from := old.stage;
  elsif new.stage <> 'closed' then
    new.closed_from := null;
  end if;
  return new;
end $$;
drop trigger if exists internship_closed_from on public.internship_applications;
create trigger internship_closed_from
  before update of stage on public.internship_applications
  for each row execute function public.internship_track_closed_from();

with last_open as (
  select distinct on (application_id) application_id,
    substring(description from ' to (applied|oa|interview|offer)$') as stage
  from public.internship_activity_events
  where event_type = 'stage_change'
    and description ~ ' to (applied|oa|interview|offer)$'
  order by application_id, created_at desc
)
update public.internship_applications a
set closed_from = coalesce(l.stage, case when a.applied_at is not null then 'applied' else 'wishlist' end)
from public.internship_applications b
left join last_open l on l.application_id = b.id
where a.id = b.id and a.stage = 'closed' and a.closed_from is null;

-- Email response scanner.
create table if not exists public.internship_responses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  message_id text not null,
  company text not null,
  role_title text,
  kind text not null check (kind in ('confirmation', 'rejection', 'assessment', 'interview', 'offer', 'other')),
  summary text not null default '',
  email_url text check (email_url is null or email_url ~ '^https://'),
  received_at timestamptz not null,
  application_id uuid references public.internship_applications (id) on delete set null,
  status text not null default 'review' check (status in ('applied', 'review', 'no_change', 'undone', 'dismissed')),
  previous jsonb,
  new_stage text,
  created_at timestamptz not null default now(),
  unique (user_id, message_id)
);
create index if not exists internship_responses_recent on public.internship_responses (user_id, received_at desc);
create index if not exists internship_responses_application on public.internship_responses (application_id);
alter table public.internship_responses enable row level security;
create policy "Users can manage their own internship responses"
  on public.internship_responses for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Moves the card a response is about. Runs as the caller, so RLS decides which
-- cards a signed-in owner can touch. Offers are never applied without a click.
create or replace function public.internship_apply_response(
  p_id uuid, p_application_id uuid default null, p_auto boolean default false
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  r public.internship_responses;
  a public.internship_applications;
  target text;
  rank_now int;
  rank_new int;
  result text;
  order_of constant text[] := array['wishlist', 'applied', 'oa', 'interview', 'offer'];
begin
  select * into r from public.internship_responses where id = p_id for update;
  if not found then raise exception 'Response not found'; end if;
  if r.status = 'applied' then return 'applied'; end if;

  select * into a from public.internship_applications
    where id = coalesce(p_application_id, r.application_id) and user_id = r.user_id for update;
  if not found then raise exception 'Pick the application this email is about'; end if;

  target := case r.kind
    when 'confirmation' then 'applied' when 'rejection' then 'closed'
    when 'assessment' then 'oa' when 'interview' then 'interview'
    when 'offer' then 'offer' end;
  rank_now := array_position(order_of, a.stage);
  rank_new := array_position(order_of, target);

  if target is null then
    result := 'no_change';
  elsif a.stage = 'closed' then
    -- An email that fits a card already closed as rejected adds nothing new; one
    -- that would reopen it needs a person.
    if a.closed_reason = 'rejected' and (r.kind = 'rejection' or p_auto) then result := 'no_change';
    elsif p_auto and r.kind in ('confirmation') then result := 'no_change';
    elsif p_auto then result := 'review';
    else result := 'applied'; end if;
  elsif target <> 'closed' and rank_new <= rank_now then
    result := 'no_change';
  elsif p_auto and (r.kind = 'offer' or a.stage = 'offer') then
    result := 'review';
  else
    result := 'applied';
  end if;

  update public.internship_responses set
    application_id = a.id,
    status = result,
    new_stage = case when result = 'applied' then target end,
    previous = case when result = 'applied' then jsonb_build_object(
      'stage', a.stage, 'closed_reason', a.closed_reason,
      'applied_at', a.applied_at, 'closed_from', a.closed_from) end
  where id = r.id;

  if result = 'applied' then
    update public.internship_applications set
      stage = target,
      closed_reason = case when target = 'closed' then 'rejected' end,
      applied_at = coalesce(a.applied_at, r.received_at),
      updated_at = now()
    where id = a.id;
    insert into public.internship_activity_events (user_id, application_id, event_type, description)
    values (r.user_id, a.id,
      case when r.kind = 'rejection' then 'rejected' else 'email_response' end,
      initcap(r.kind) || ' email received from ' || r.company || ' on ' ||
        to_char(r.received_at at time zone 'America/New_York', 'Mon FMDD, YYYY'));
  end if;
  return result;
end $$;

create or replace function public.internship_undo_response(p_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  r public.internship_responses;
  a public.internship_applications;
begin
  select * into r from public.internship_responses where id = p_id for update;
  if not found then raise exception 'Response not found'; end if;
  if r.status <> 'applied' then return r.status; end if;
  select * into a from public.internship_applications where id = r.application_id for update;
  if found then
    if a.stage <> r.new_stage then
      raise exception 'This card has moved since, so change its stage on the card instead';
    end if;
    update public.internship_applications set
      stage = r.previous ->> 'stage',
      closed_reason = r.previous ->> 'closed_reason',
      applied_at = (r.previous ->> 'applied_at')::timestamptz,
      updated_at = now()
    where id = a.id;
    insert into public.internship_activity_events (user_id, application_id, event_type, description)
    values (r.user_id, a.id, 'email_response', 'Undid the change from the ' || r.kind || ' email');
  end if;
  update public.internship_responses set status = 'undone' where id = r.id;
  return 'undone';
end $$;

-- What the scheduled scan calls. Safe to repeat: a message is recorded once.
-- Items: message_id, company, role_title, kind, summary, email_url, received_at,
-- application_id (only when the match is certain).
create or replace function public.internship_record_responses(p_user_id uuid, p_items jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  item jsonb;
  new_id uuid;
  outcome text;
  app uuid;
  counts jsonb := '{"applied":0,"review":0,"no_change":0,"skipped":0}';
begin
  -- Oldest first, so a confirmation is read before the rejection that followed it.
  for item in select value from jsonb_array_elements(p_items) order by (value ->> 'received_at')::timestamptz loop
    select id into app from public.internship_applications
      where user_id = p_user_id and id = nullif(item ->> 'application_id', '')::uuid;
    insert into public.internship_responses
      (user_id, message_id, company, role_title, kind, summary, email_url, received_at, application_id)
    values (p_user_id, item ->> 'message_id', left(item ->> 'company', 200), left(item ->> 'role_title', 300),
      item ->> 'kind', left(coalesce(item ->> 'summary', ''), 500), nullif(item ->> 'email_url', ''),
      (item ->> 'received_at')::timestamptz, app)
    on conflict (user_id, message_id) do nothing
    returning id into new_id;
    if new_id is null then
      outcome := 'skipped';
    elsif app is null then
      outcome := 'review';
    else
      outcome := public.internship_apply_response(new_id, app, true);
    end if;
    counts := jsonb_set(counts, array[outcome], to_jsonb((counts ->> outcome)::int + 1));
    new_id := null;
  end loop;
  return counts;
end $$;

revoke execute on function public.internship_record_responses(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.internship_apply_response(uuid, uuid, boolean) from public, anon;
revoke execute on function public.internship_undo_response(uuid) from public, anon;
grant execute on function public.internship_apply_response(uuid, uuid, boolean) to authenticated, service_role;
grant execute on function public.internship_undo_response(uuid) to authenticated, service_role;
grant execute on function public.internship_record_responses(uuid, jsonb) to service_role;
