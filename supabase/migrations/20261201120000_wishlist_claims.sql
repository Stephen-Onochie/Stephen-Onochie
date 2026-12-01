-- Christmas wishlist claims for the unlisted /wishlist page. The items live in
-- code (lib/wishlist/items.ts); this table only records that an item was bought.
-- Deliberately anonymous: no name, email or IP is stored, so the owner can see
-- what's taken but never who bought it. undo_hash lets the buyer's own browser
-- undo a mistaken tap.
create table public.wishlist_claims (
  item_id text primary key check (char_length(item_id) <= 80),
  undo_hash text not null,
  claimed_at timestamptz not null default now()
);

-- Only the service-role API route touches this table.
alter table public.wishlist_claims enable row level security;
