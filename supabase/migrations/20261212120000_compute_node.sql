-- Compute Node (/apps/compute-node): live metrics from the home PC agent, and
-- the GitHub token the vault mind map reads with.

-- One row per registered PC. Only the SHA-256 of its key is kept. Service-role
-- only (RLS, no policies); the page reaches it through the owner-only API.
create table if not exists public.compute_node_agents (
  host_name text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  key_hash text not null,
  key_hint text,
  key_created_at timestamptz not null default now(),
  enabled boolean not null default true
);
alter table public.compute_node_agents enable row level security;

-- Latest snapshot per host, overwritten on every push. Realtime drives the page.
create table if not exists public.compute_node_status (
  host_name text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  received_at timestamptz not null default now(),
  payload jsonb not null
);
alter table public.compute_node_status enable row level security;
drop policy if exists "compute_node_status owner read" on public.compute_node_status;
create policy "compute_node_status owner read" on public.compute_node_status
  for select using (auth.uid() = user_id);

-- One row per host per minute, kept 7 days, for the charts.
create table if not exists public.compute_node_history (
  host_name text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket timestamptz not null,
  cpu_temp_c numeric,
  gpu_temp_c numeric,
  cpu_load_pct numeric,
  gpu_load_pct numeric,
  ram_used_pct numeric,
  primary key (host_name, bucket)
);
alter table public.compute_node_history enable row level security;
drop policy if exists "compute_node_history owner read" on public.compute_node_history;
create policy "compute_node_history owner read" on public.compute_node_history
  for select using (auth.uid() = user_id);
create index if not exists compute_node_history_user_bucket on public.compute_node_history (user_id, bucket desc);

create or replace function public.compute_node_num(v jsonb)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end
$$;

-- The PC calls this directly through PostgREST with the anon key, so pushes
-- every 10 s never touch Vercel. The agent key is the only credential.
create or replace function public.compute_node_ingest(p_host text, p_secret text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agent public.compute_node_agents%rowtype;
  v_ram_used numeric;
  v_ram_total numeric;
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 16384 then
    raise exception 'invalid payload' using errcode = '22023';
  end if;

  select * into v_agent from public.compute_node_agents where host_name = p_host;
  if not found
     or not v_agent.enabled
     or p_secret is null
     or encode(extensions.digest(convert_to(p_secret, 'UTF8'), 'sha256'), 'hex') <> v_agent.key_hash then
    raise exception 'unauthorized' using errcode = '28000';
  end if;

  insert into public.compute_node_status (host_name, user_id, received_at, payload)
  values (p_host, v_agent.user_id, now(), p_payload)
  on conflict (host_name) do update
    set user_id = excluded.user_id, received_at = excluded.received_at, payload = excluded.payload;

  v_ram_used := public.compute_node_num(p_payload #> '{ram,used_gb}');
  v_ram_total := public.compute_node_num(p_payload #> '{ram,total_gb}');

  insert into public.compute_node_history
    (host_name, user_id, bucket, cpu_temp_c, gpu_temp_c, cpu_load_pct, gpu_load_pct, ram_used_pct)
  values (
    p_host,
    v_agent.user_id,
    date_trunc('minute', now()),
    public.compute_node_num(p_payload #> '{cpu,temp_c}'),
    public.compute_node_num(p_payload #> '{gpu,temp_c}'),
    public.compute_node_num(p_payload #> '{cpu,load_pct}'),
    public.compute_node_num(p_payload #> '{gpu,load_pct}'),
    case when v_ram_total > 0 then round(v_ram_used / v_ram_total * 100, 1) end
  )
  on conflict (host_name, bucket) do nothing;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.compute_node_ingest(text, text, jsonb) from public;
grant execute on function public.compute_node_ingest(text, text, jsonb) to anon, authenticated, service_role;

-- GitHub token for the vault mind map, pasted in the page's Settings tab. It
-- lives encrypted in Supabase Vault; these are service-role only, and the
-- plain token is only ever read server-side.
create or replace function public.compute_node_vault_token_get()
returns table (token text, hint text, saved_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret, description, updated_at
  from vault.decrypted_secrets
  where name = 'compute_node_github_vault_token'
  limit 1
$$;

create or replace function public.compute_node_vault_token_set(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_hint text := right(p_token, 4);
begin
  select id into v_id from vault.secrets where name = 'compute_node_github_vault_token';
  if v_id is null then
    perform vault.create_secret(p_token, 'compute_node_github_vault_token', v_hint);
  else
    perform vault.update_secret(v_id, p_token, 'compute_node_github_vault_token', v_hint);
  end if;
end;
$$;

create or replace function public.compute_node_vault_token_clear()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from vault.secrets where name = 'compute_node_github_vault_token'
$$;

revoke all on function public.compute_node_vault_token_get() from public, anon, authenticated;
revoke all on function public.compute_node_vault_token_set(text) from public, anon, authenticated;
revoke all on function public.compute_node_vault_token_clear() from public, anon, authenticated;
grant execute on function public.compute_node_vault_token_get() to service_role;
grant execute on function public.compute_node_vault_token_set(text) to service_role;
grant execute on function public.compute_node_vault_token_clear() to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'compute_node_status'
     ) then
    alter publication supabase_realtime add table public.compute_node_status;
  end if;
end;
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'compute-node-history-prune',
      '17 4 * * *',
      $job$delete from public.compute_node_history where bucket < now() - interval '7 days'$job$
    );
  end if;
end;
$$;
