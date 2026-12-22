-- Administrative scope: city admins stay inside their city, super admin governs all.
begin;
\ir fixtures_rls.psql
select plan(18);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select ok((select count(*) from public.audit_log
           where city_id = 'b1000000-0000-0000-0000-00000000000a') > 0,
  'city admin reads audit rows of their city');
select is((select count(*) from public.audit_log where city_id is null), 0::bigint,
  'city admin cannot read platform-wide audit rows');

select is(
  (select public.admin_save_zone(
     null::uuid, 'b1000000-0000-0000-0000-00000000000a', 'منطقة جديدة',
     1800::bigint, 0::bigint, 10::smallint, 20::smallint, true, null::jsonb
   ) ->> 'name_ar'),
  'منطقة جديدة', 'city admin may add a zone to their city through the RPC');

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b2000000-0000-0000-0000-00000000000b', 'منطقة دخيلة',
    1800::bigint, 0::bigint, 10::smallint, 20::smallint, true, null::jsonb
  )
$q$, '42501', null, 'city admin cannot add a zone to another city');

select is(
  (select public.admin_set_setting(
     'catalog.search_enabled', 'b1000000-0000-0000-0000-00000000000a', 'false'::jsonb
   ) ->> 'value'),
  'false', 'city admin may change their city settings through the RPC');

select throws_ok($q$
  select public.admin_set_setting('orders.coupon_enabled', null, 'false'::jsonb)
$q$, '42501', null, 'city admin cannot change global settings');

select throws_ok($q$
  insert into public.coverage_zones (city_id, name_ar, delivery_fee_piastres)
  values ('b1000000-0000-0000-0000-00000000000a', 'منطقة مباشرة', 1800)
$q$, '42501', null, 'a city admin cannot insert a zone with a direct write');

select throws_ok($q$
  update public.settings set value = 'false'::jsonb where key = 'features.city_test'
$q$, '42501', null, 'a city admin cannot update settings with a direct write');

select throws_ok($q$
  insert into public.user_platform_roles (user_id, role, city_id)
  values ('c1000000-0000-0000-0000-000000000001', 'admin',
          'b1000000-0000-0000-0000-00000000000a')
$q$, '42501', null, 'city admin cannot grant platform roles');

select is((select count(*) from public.coupons), 2::bigint,
  'city admin sees every coupon of their city');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.coupons), 0::bigint,
  'second city admin sees no coupons from the other city');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.coupons), 1::bigint,
  'restaurant owner sees only their own coupon');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_set_setting('orders.coupon_enabled', null, 'true'::jsonb) ->> 'value'),
  'true', 'super admin may change global settings through the RPC');

select is(
  (select public.admin_grant_role(
     'c2000000-0000-0000-0000-000000000002', 'admin', 'b2000000-0000-0000-0000-00000000000b'
   ) ->> 'ok'),
  'true', 'super admin may grant platform roles through the RPC');

select is(
  (select public.admin_revoke_role(
     'c2000000-0000-0000-0000-000000000002', 'admin', 'b2000000-0000-0000-0000-00000000000b'
   ) ->> 'ok'),
  'true', 'super admin may revoke platform roles through the RPC');

select throws_ok($q$
  insert into public.user_platform_roles (user_id, role, city_id)
  values ('c2000000-0000-0000-0000-000000000002', 'super_admin', null)
$q$, '42501', null, 'even a super admin cannot insert a role with a direct write');

select ok((select count(*) from public.audit_log) >= 2,
  'super admin sees the whole audit trail');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.audit_log), 0::bigint,
  'customer sees no audit rows');

reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
