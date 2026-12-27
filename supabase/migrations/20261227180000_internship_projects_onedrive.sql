-- Project ideas: something to build for skills a posting wants and About Me
-- lacks. An idea reaches a resume only after it is built and added to About Me.
create table if not exists public.internship_project_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  pitch text not null default '',
  skills text[] not null default '{}',
  steps text[] not null default '{}',
  interview_questions text[] not null default '{}',
  status text not null default 'idea' check (status in ('idea', 'building', 'done', 'dismissed')),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists internship_project_ideas_user on public.internship_project_ideas (user_id, status);
alter table public.internship_project_ideas enable row level security;
create policy "Users can manage their own project ideas"
  on public.internship_project_ideas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.internship_project_idea_cards (
  idea_id uuid not null references public.internship_project_ideas (id) on delete cascade,
  application_id uuid not null references public.internship_applications (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (idea_id, application_id)
);
create index if not exists internship_project_idea_cards_app on public.internship_project_idea_cards (application_id);
create index if not exists internship_project_idea_cards_user on public.internship_project_idea_cards (user_id);
alter table public.internship_project_idea_cards enable row level security;
create policy "Users can manage their own project idea links"
  on public.internship_project_idea_cards for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- True when this file supersedes one the tracker already put in OneDrive under
-- the same name, so the copy may overwrite it. Anything else is never overwritten.
alter table public.internship_documents
  add column if not exists replaces_synced boolean not null default false;

-- The token that starts the OneDrive copy task, in Vault like the site's other pasted tokens.
create or replace function public.internship_onedrive_token_get()
returns table (token text, hint text, saved_at timestamptz)
language sql security definer set search_path = '' as $$
  select decrypted_secret, description, updated_at from vault.decrypted_secrets
  where name = 'internship_onedrive_task_token' limit 1
$$;
create or replace function public.internship_onedrive_token_set(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'internship_onedrive_task_token';
  if v_id is null then
    perform vault.create_secret(p_token, 'internship_onedrive_task_token', right(p_token, 4));
  else
    perform vault.update_secret(v_id, p_token, 'internship_onedrive_task_token', right(p_token, 4));
  end if;
end $$;
revoke all on function public.internship_onedrive_token_get() from public, anon, authenticated;
revoke all on function public.internship_onedrive_token_set(text) from public, anon, authenticated;
grant execute on function public.internship_onedrive_token_get() to service_role;
grant execute on function public.internship_onedrive_token_set(text) to service_role;
