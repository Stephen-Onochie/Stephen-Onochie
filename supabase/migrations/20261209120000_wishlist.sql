-- Christmas wishlist: the unlisted /wishlist page family buys from, edited in
-- the private /apps/wishlist module.
-- wishlist_items: the gifts. wishlist_settings: the sizes shown at the top.
-- wishlist_claims: that an item was bought. Deliberately anonymous: no name,
-- email or IP, and no policy lets even the owner's session read it, so the
-- owner's manager can't show what is taken. undo_hash lets the buyer's own
-- browser undo a mistaken tap.

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (char_length(category) between 1 and 40),
  name text not null check (char_length(name) between 1 and 120),
  brand text not null default '' check (char_length(brand) <= 80),
  detail text not null default '' check (char_length(detail) <= 300),
  price text not null default '' check (char_length(price) <= 40),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 2000)),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wishlist_items_user_idx on public.wishlist_items (user_id, category, sort);

alter table public.wishlist_items enable row level security;

create policy "Users can manage their own wishlist items"
  on public.wishlist_items
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table public.wishlist_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sizes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.wishlist_settings enable row level security;

create policy "Users can manage their own wishlist settings"
  on public.wishlist_settings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table public.wishlist_claims (
  item_id uuid primary key references public.wishlist_items(id) on delete cascade,
  undo_hash text not null,
  claimed_at timestamptz not null default now()
);

-- Only the service-role routes touch this table.
alter table public.wishlist_claims enable row level security;
