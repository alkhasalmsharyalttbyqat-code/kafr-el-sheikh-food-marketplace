-- P4: administration approval and the merchant open/close toggle.
begin;
\ir fixtures_rls.psql
select plan(11);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_approve_restaurant('f3000000-0000-0000-0000-000000000003', true, 'مستوفية') ->> 'status'),
  'active', 'a city admin approves a draft restaurant');

select is(
  (select status from public.restaurants where id = 'f3000000-0000-0000-0000-000000000003'),
  'active', 'the approval is persisted');

select is(
  (select count(*)::int from public.audit_log
    where action = 'restaurant.approve'
      and entity_id = 'f3000000-0000-0000-0000-000000000003'),
  1, 'the approval is audited');

select is(
  (select public.admin_approve_restaurant('f1000000-0000-0000-0000-000000000001', false, 'إيقاف مؤقت') ->> 'status'),
  'suspended', 'a city admin can suspend a restaurant');

select is(
  (select is_accepting_orders from public.restaurants where id = 'f1000000-0000-0000-0000-000000000001'),
  false, 'suspension closes the shop for orders');

set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';

select throws_ok($q$
  select public.admin_approve_restaurant('f1000000-0000-0000-0000-000000000001', true, null)
$q$, '42501', null, 'an admin of another city cannot approve');

set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok($q$
  select public.admin_approve_restaurant('f1000000-0000-0000-0000-000000000001', true, null)
$q$, '42501', null, 'a restaurant owner cannot approve their own shop');

select throws_ok($q$
  select public.set_restaurant_accepting('f1000000-0000-0000-0000-000000000001', true)
$q$, '42501', null, 'a suspended restaurant cannot open for orders');

reset role;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated"}';
update public.restaurants set status = 'active'
where id = 'f1000000-0000-0000-0000-000000000001';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  (select public.set_restaurant_accepting('f1000000-0000-0000-0000-000000000001', true) ->> 'is_accepting_orders'),
  'true', 'the owner can open the shop');

set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

select throws_ok($q$
  select public.set_restaurant_accepting('f1000000-0000-0000-0000-000000000001', false)
$q$, '42501', null, 'staff cannot toggle the shop');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok($q$
  select public.set_restaurant_accepting('f1000000-0000-0000-0000-000000000001', false)
$q$, '42501', null, 'anonymous visitors cannot toggle the shop');

select * from finish();
rollback;
