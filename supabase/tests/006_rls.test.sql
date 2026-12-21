-- Defense in depth: no public table may be readable without a policy (P2 adds them).
begin;
select plan(2);

select is(
  (select count(*) from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0::bigint,
  'every public table has RLS enabled');

select is(
  (select count(*) from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'),
  31::bigint,
  'the P1 schema exposes 31 tables');

select * from finish();
rollback;
