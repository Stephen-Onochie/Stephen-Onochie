-- The party is over: guest lookup, door scanner and ticket images stop being
-- public. Nothing is deleted, and /apps/ojis keeps working (service role).
-- Tables and functions made outside this repo may be missing locally, so
-- everything is looked up by name.
--
-- To undo: grant execute on the ojis_ functions (except ojis_sr_*, ojis_admin_ok)
-- to anon, set storage.buckets.public = true for ojis-tickets, and recreate
--   create policy ojis_tickets_public_read on storage.objects for select
--     to anon, authenticated using (bucket_id = 'ojis-tickets');
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and p.prokind='f' and p.proname like 'ojis\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
  for r in select c.oid::regclass as rel, c.relkind from pg_class c join pg_namespace n on n.oid=c.relnamespace
           where n.nspname='public' and c.relname like 'ojis\_%' and c.relkind in ('r','v','S') loop
    if r.relkind='S' then
      execute format('revoke all on sequence %s from public, anon, authenticated', r.rel);
    else
      execute format('revoke all on table %s from public, anon, authenticated', r.rel);
    end if;
  end loop;
end $$;
update storage.buckets set public=false where id='ojis-tickets';
drop policy if exists ojis_tickets_public_read on storage.objects;
