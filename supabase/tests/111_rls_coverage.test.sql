-- Acceptance gate: no table without RLS, no client grant without a policy.
begin;
select plan(4);

select is((
  select count(*) from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
), 0::bigint, 'every public table has RLS enabled');

select is((
  select count(*) from (
    select distinct g.table_name
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.grantee in ('anon', 'authenticated')
      and not exists (
        select 1 from pg_policies p
        where p.schemaname = 'public' and p.tablename = g.table_name
      )
  ) t
), 0::bigint, 'every client-visible table has at least one policy');

select is((
  select count(*) from information_schema.role_table_grants
  where table_schema = 'public'
    and table_name in ('outbox_events', 'usage_snapshots')
    and grantee in ('anon', 'authenticated')
), 0::bigint, 'server-only tables expose no client privilege');

select cmp_ok((
  select count(*) from pg_policies where schemaname = 'storage'
), '>=', 5::bigint, 'storage policies are installed');

select * from finish();
rollback;
