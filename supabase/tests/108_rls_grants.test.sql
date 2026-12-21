-- Least privilege: the GRANT matrix itself, independent of RLS.
begin;
\ir fixtures_rls.psql
select plan(7);

select is((
  select count(*) from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'anon'
    and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
), 0::bigint, 'anon holds no write privilege on any public table');

select is((
  select count(*) from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated'
    and privilege_type = 'INSERT'
    and table_name in ('orders', 'order_items', 'order_item_options',
                       'order_status_history', 'coupon_redemptions', 'audit_log')
), 0::bigint, 'clients cannot insert into financial or audit tables');

select is((
  select count(*) from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated'
    and privilege_type = 'UPDATE'
    and table_name in ('orders', 'order_status_history', 'coupon_redemptions', 'audit_log')
), 0::bigint, 'clients cannot update financial or audit tables');

select is((
  select count(*) from information_schema.role_table_grants
  where table_schema = 'public' and grantee = 'authenticated'
    and privilege_type = 'DELETE'
    and table_name in ('orders', 'order_items', 'audit_log')
), 0::bigint, 'clients cannot delete orders or audit rows');

set local role anon;
select throws_ok($q$ select count(*) from public.outbox_events $q$,
  '42501', null, 'anon cannot read the outbox');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($q$ select count(*) from public.outbox_events $q$,
  '42501', null, 'customers cannot read the outbox');
select throws_ok($q$
  insert into public.notifications (user_id, type, title_ar, body_ar)
  values ('c1000000-0000-0000-0000-000000000001', 'fake', 'عنوان', 'نص')
$q$, '42501', null, 'customers cannot fabricate notifications');
reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
