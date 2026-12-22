-- Administrative scope: city admins stay inside their city, super admin governs all.
begin;
\ir fixtures_rls.psql
select plan(14);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select ok((select count(*) from public.audit_log
           where city_id = 'b1000000-0000-0000-0000-00000000000a') > 0,
  'city admin reads audit rows of their city');
select is((select count(*) from public.audit_log where city_id is null), 0::bigint,
  'city admin cannot read platform-wide audit rows');

with u as (
  insert into public.coverage_zones (city_id, name_ar, delivery_fee_piastres)
  values ('b1000000-0000-0000-0000-00000000000a', 'منطقة جديدة', 1800) returning 1
)
select is((select count(*) from u), 1::bigint, 'city admin may add a zone to their city');

select throws_ok($q$
  insert into public.coverage_zones (city_id, name_ar, delivery_fee_piastres)
  values ('b2000000-0000-0000-0000-00000000000b', 'منطقة دخيلة', 1800)
$q$, '42501', null, 'city admin cannot add a zone to another city');

with u as (
  update public.settings set value = 'false'::jsonb
  where key = 'features.city_test' and city_id = 'b1000000-0000-0000-0000-00000000000a'
  returning 1
)
select is((select count(*) from u), 1::bigint, 'city admin may change their city settings');

with u as (
  update public.settings set value = 'false'::jsonb
  where key = 'features.rls_test' and city_id is null returning 1
)
select is((select count(*) from u), 0::bigint, 'city admin cannot change global settings');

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

with u as (
  update public.settings set value = 'true'::jsonb
  where key = 'features.rls_test' and city_id is null returning 1
)
select is((select count(*) from u), 1::bigint, 'super admin may change global settings');

with u as (
  insert into public.user_platform_roles (user_id, role, city_id)
  values ('c2000000-0000-0000-0000-000000000002', 'admin',
          'b2000000-0000-0000-0000-00000000000b') returning 1
)
select is((select count(*) from u), 1::bigint, 'super admin may grant platform roles');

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
