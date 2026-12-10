-- A product photo per wishlist gift. Filled in automatically from the gift's
-- link when it is first added (app/api/wishlist/image), editable afterwards.
-- https only, so the family page never loads mixed content.
alter table public.wishlist_items
  add column image_url text
  check (image_url is null or (image_url ~* '^https://' and char_length(image_url) <= 2000));
