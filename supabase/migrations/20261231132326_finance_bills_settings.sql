create table public.finance_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (length(key) between 1 and 200),
  name text not null check (length(name) between 1 and 120),
  -- A decision about a detected charge, a bill typed in, or a free trial
  kind text not null default 'detected' check (kind in ('detected','manual','trial')),
  status text not null default 'active' check (status in ('active','keep','cancel','dismissed')),
  amount numeric(14,2),
  cadence_days integer check (cadence_days in (7,14,30,91,365)),
  next_date date,
  reviewed_on date,
  created_at timestamptz not null default now(),
  unique (user_id, key)
);
create table public.finance_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  invest_pct numeric(5,2) not null default 30 check (invest_pct between 0 and 100),
  cushion numeric(14,2) not null default 0 check (cushion >= 0)
);
do $$
declare t text;
begin
  foreach t in array array['finance_bills','finance_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "Owner" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Two-factor session" on public.%I as restrictive for all to authenticated using ((select auth.jwt()->>''aal'') = ''aal2'') with check ((select auth.jwt()->>''aal'') = ''aal2'')', t);
  end loop;
end $$;
