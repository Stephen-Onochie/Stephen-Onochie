-- Finance (/apps/finance). Money is numeric dollars: negative = out, positive = in.
-- Every table needs both the owner's row and a session that passed two-factor
-- (aal2), because browser queries reach the database without the site's checks.

create table public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  name text not null,
  institution text not null default '',
  mask text not null default '',
  kind text not null default 'other' check (kind in ('checking','savings','cd','credit','investment','cash','property','loan','other')),
  source text not null default 'import' check (source in ('import','plaid','manual')),
  external_id text,
  balance numeric(14,2),
  balance_at timestamptz,
  usable_from date,
  included boolean not null default true,
  business boolean not null default false,
  -- Credit cards, from the bank once connected
  credit_limit numeric(14,2),
  statement_balance numeric(14,2),
  statement_date date,
  min_payment numeric(14,2),
  payment_due date,
  last_payment numeric(14,2),
  last_payment_date date,
  apr numeric(6,3),
  created_at timestamptz not null default now(),
  unique (user_id, key)
);

create table public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  kind text not null default 'spend' check (kind in ('spend','income','transfer')),
  color text not null default '#8C7355',
  monthly_cap numeric(14,2),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.finance_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  match text not null check (length(match) between 2 and 200),
  rename text,
  category_id uuid references public.finance_categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, match)
);

create table public.finance_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid references public.finance_accounts(id) on delete cascade,
  parent_id uuid references public.finance_transactions(id) on delete cascade,
  date date not null,
  amount numeric(14,2) not null,
  raw_name text not null default '',
  name text not null,
  category_id uuid references public.finance_categories(id) on delete set null,
  sorted_by text check (sorted_by in ('import','rule','claude','you')),
  needs_review boolean not null default false,
  note text not null default '',
  tags text[] not null default '{}',
  ignored boolean not null default false,
  pending boolean not null default false,
  source text not null default 'import' check (source in ('import','plaid','manual')),
  import_key text not null,
  created_at timestamptz not null default now(),
  unique (user_id, import_key)
);
create index finance_tx_date_idx on public.finance_transactions (user_id, date desc, id);
create index finance_tx_category_idx on public.finance_transactions (category_id);
create index finance_tx_account_idx on public.finance_transactions (account_id);
create index finance_tx_parent_idx on public.finance_transactions (parent_id);
create index finance_tx_review_idx on public.finance_transactions (user_id) where needs_review;
create index finance_rules_category_idx on public.finance_rules (category_id);

create table public.finance_credit_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  score integer not null check (score between 300 and 850),
  model text not null,
  bureau text not null default '',
  checked_on date not null,
  created_at timestamptz not null default now(),
  unique (user_id, model, bureau, checked_on)
);

do $$
declare t text;
begin
  foreach t in array array['finance_accounts','finance_categories','finance_rules','finance_transactions','finance_credit_scores'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "Owner" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Two-factor session" on public.%I as restrictive for all to authenticated using ((select auth.jwt()->>''aal'') = ''aal2'') with check ((select auth.jwt()->>''aal'') = ''aal2'')', t);
  end loop;
end $$;
