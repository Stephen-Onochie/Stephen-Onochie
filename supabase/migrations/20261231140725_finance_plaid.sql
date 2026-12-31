-- Live bank connections through Plaid. Access tokens live in Supabase Vault and
-- only the service role can read them; the browser never sees a token or cursor.
create table public.finance_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null unique,
  institution_id text not null default '',
  institution text not null,
  kind text not null default 'bank' check (kind in ('bank','investment')),
  secret_id uuid,
  cursor text,
  status text not null default 'ok' check (status in ('ok','reconnect','error','removed')),
  error text,
  last_synced timestamptz,
  syncing_at timestamptz,
  created_at timestamptz not null default now()
);
create index finance_connections_user_idx on public.finance_connections (user_id);

alter table public.finance_accounts
  add column connection_id uuid references public.finance_connections(id) on delete set null,
  -- Last day covered by an imported file when the bank was connected
  add column import_through date;
create index finance_accounts_connection_idx on public.finance_accounts (connection_id);

alter table public.finance_transactions add column plaid_id text;
create unique index finance_tx_plaid_idx on public.finance_transactions (user_id, plaid_id);

create table public.finance_balance_days (
  account_id uuid not null references public.finance_accounts(id) on delete cascade,
  day date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  balance numeric(14,2) not null,
  primary key (account_id, day)
);
create index finance_balance_days_user_idx on public.finance_balance_days (user_id, day);

create table public.finance_holdings (
  account_id uuid not null references public.finance_accounts(id) on delete cascade,
  security_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  ticker text,
  name text not null,
  quantity numeric not null,
  price numeric,
  value numeric(14,2),
  cost_basis numeric(14,2),
  as_of date not null,
  primary key (account_id, security_id)
);
create index finance_holdings_user_idx on public.finance_holdings (user_id);

do $$
declare t text;
begin
  foreach t in array array['finance_connections','finance_balance_days','finance_holdings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create policy "Owner" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "Two-factor session" on public.%I as restrictive for all to authenticated using ((select auth.jwt()->>''aal'') = ''aal2'') with check ((select auth.jwt()->>''aal'') = ''aal2'')', t);
  end loop;
end $$;
grant select (id, institution, kind, status, error, last_synced, created_at) on public.finance_connections to authenticated;
grant select on public.finance_balance_days, public.finance_holdings to authenticated;

create function public.finance_token_save(p_token text) returns uuid
language sql security definer set search_path = '' as $$
  select vault.create_secret(p_token, 'finance_plaid_' || gen_random_uuid(), 'Plaid access token')
$$;
create function public.finance_token_read(p_secret uuid) returns text
language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where id = p_secret and name like 'finance_plaid_%'
$$;
create function public.finance_token_drop(p_secret uuid) returns void
language sql security definer set search_path = '' as $$
  delete from vault.secrets where id = p_secret and name like 'finance_plaid_%'
$$;
create function public.finance_cron_secret() returns text
language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'finance_cron_secret'
$$;
revoke execute on function public.finance_token_save(text), public.finance_token_read(uuid), public.finance_token_drop(uuid), public.finance_cron_secret() from public, anon, authenticated;
grant execute on function public.finance_token_save(text), public.finance_token_read(uuid), public.finance_token_drop(uuid), public.finance_cron_secret() to service_role;

select vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'finance_cron_secret', 'Calls /api/cron/finance-sync')
where not exists (select 1 from vault.secrets where name = 'finance_cron_secret');

select cron.schedule('finance-sync', '23 */4 * * *', $job$
  select net.http_get(
    url := 'https://www.stephenonochie.com/api/cron/finance-sync',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'finance_cron_secret')),
    timeout_milliseconds := 120000
  )
  where exists (select 1 from public.finance_connections where status <> 'removed')
$job$);
