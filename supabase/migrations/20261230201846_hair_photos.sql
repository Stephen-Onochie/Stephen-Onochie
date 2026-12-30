-- Hair growth tracker (/apps/hair): weekly progress photos, owner-only.
create table public.hair_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  angle text not null check (angle in ('left', 'right', 'front', 'crown')),
  path text not null unique,
  taken_on date not null,
  created_at timestamptz not null default now()
);

create index hair_photos_user_taken on public.hair_photos (user_id, taken_on desc);

alter table public.hair_photos enable row level security;

create policy "Users manage their own hair photos"
  on public.hair_photos for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hair-photos', 'hair-photos', false, 5242880, array['image/jpeg']);

create policy "Users read own hair photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'hair-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users upload own hair photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'hair-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users delete own hair photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'hair-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
