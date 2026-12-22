-- P7.2 · Administrative direct-write hardening (ADR-0020).
--
-- Two layers, both asserted here:
--   1. the privilege layer — the tables an administrator used to write directly no
--      longer grant INSERT/UPDATE/DELETE, so PostgREST answers 42501 before RLS is
--      even consulted;
--   2. the policy layer — the tables that still accept merchant or applicant
--      writes dropped their administrative branch, so an aal2 admin who keeps a
--      column grant still changes nothing.
--
-- Every administrative capability is then exercised through its RPC: role, city
-- scope, assurance level and audit row.

begin;
\ir fixtures_rls.psql

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('c3000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'cust-c@example.test', now(), now());
insert into public.profiles (id, full_name)
values ('c3000000-0000-0000-0000-000000000003', 'عميل ج')
on conflict (id) do nothing;

insert into public.restaurant_applications (
  id, city_id, applicant_id, restaurant_name_ar, phone, address_text, status
) values
  ('ae000000-0000-0000-0000-000000000072', 'b1000000-0000-0000-0000-00000000000a',
   'c1000000-0000-0000-0000-000000000001', 'مطعم قيد المراجعة', '01000000000', 'شارع أ', 'pending'),
  ('ae000000-0000-0000-0000-000000000073', 'b2000000-0000-0000-0000-00000000000b',
   'c2000000-0000-0000-0000-000000000002', 'مطعم المدينة ب', '01111111111', 'شارع ب', 'pending'),
  ('ae000000-0000-0000-0000-000000000074', 'b1000000-0000-0000-0000-00000000000a',
   'c3000000-0000-0000-0000-000000000003', 'مطعم السحب', '01000000001', 'شارع ج', 'pending');

select plan(73);

-- ── 1 · The privilege layer: direct administrative writes are gone ──────────
-- A city admin on aal2 — fully authenticated, second factor present — is still
-- refused, because the capability no longer exists at the table level.

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select throws_ok($q$
  insert into public.coverage_zones (city_id, name_ar, delivery_fee_piastres)
  values ('b1000000-0000-0000-0000-00000000000a', 'منطقة مباشرة', 900)
$q$, '42501', null, 'aal2 city admin cannot INSERT a zone directly');

select throws_ok($q$
  update public.coverage_zones set delivery_fee_piastres = 1
  where id = 'b1100000-0000-0000-0000-000000000001'
$q$, '42501', null, 'aal2 city admin cannot UPDATE a zone directly');

select throws_ok($q$
  delete from public.coverage_zones where id = 'b1100000-0000-0000-0000-000000000001'
$q$, '42501', null, 'aal2 city admin cannot DELETE a zone directly');

select throws_ok($q$
  insert into public.settings (key, city_id, value)
  values ('orders.coupon_enabled', 'b1000000-0000-0000-0000-00000000000a', 'false'::jsonb)
$q$, '42501', null, 'aal2 city admin cannot INSERT a setting directly');

select throws_ok($q$
  update public.settings set value = 'false'::jsonb where key = 'features.city_test'
$q$, '42501', null, 'aal2 city admin cannot UPDATE a setting directly');

select throws_ok($q$
  insert into public.restaurants (city_id, name_ar, slug)
  values ('b1000000-0000-0000-0000-00000000000a', 'مطعم مباشر', 'direct-restaurant')
$q$, '42501', null, 'aal2 city admin cannot INSERT a restaurant directly');

select throws_ok($q$
  update public.restaurants set status = 'suspended'
  where id = 'f1000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'aal2 city admin cannot UPDATE a restaurant status directly');

-- aal1 adds nothing and removes nothing: the same statements fail the same way.
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select throws_ok($q$
  insert into public.coverage_zones (city_id, name_ar, delivery_fee_piastres)
  values ('b1000000-0000-0000-0000-00000000000a', 'منطقة مباشرة', 900)
$q$, '42501', null, 'aal1 city admin cannot INSERT a zone directly');

select throws_ok($q$
  update public.settings set value = 'false'::jsonb where key = 'features.city_test'
$q$, '42501', null, 'aal1 city admin cannot UPDATE a setting directly');

-- Super admin: the escalation probe from the audit, replayed.
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select throws_ok($q$
  insert into public.user_platform_roles (user_id, role, city_id)
  values ('c1000000-0000-0000-0000-000000000001', 'super_admin', null)
$q$, '42501', null, 'aal1 super admin cannot grant a role directly');

set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select throws_ok($q$
  insert into public.user_platform_roles (user_id, role, city_id)
  values ('c1000000-0000-0000-0000-000000000001', 'super_admin', null)
$q$, '42501', null, 'aal2 super admin cannot grant a role directly');

select throws_ok($q$
  update public.user_platform_roles set role = 'super_admin'
  where user_id = 'a1000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'aal2 super admin cannot UPDATE a role directly');

select throws_ok($q$
  delete from public.user_platform_roles where user_id = 'a1000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'aal2 super admin cannot DELETE a role directly');

select throws_ok($q$
  insert into public.settings (key, city_id, value)
  values ('orders.coupon_enabled', null, 'false'::jsonb)
$q$, '42501', null, 'aal2 super admin cannot INSERT a setting directly');

-- The leftover default privileges on restaurant_applications are gone too.
select throws_ok($q$ truncate public.restaurant_applications $q$,
  '42501', null, 'no client role may TRUNCATE applications');

select throws_ok($q$
  delete from public.restaurant_applications
  where id = 'ae000000-0000-0000-0000-000000000072'
$q$, '42501', null, 'no client role may DELETE an application');

-- ── 2 · The policy layer: the administrative branch is gone ────────────────
-- These tables keep a merchant or applicant writer, so the grant stays. The
-- administrative branch is what was removed.

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select throws_ok($q$
  insert into public.coupons (city_id, restaurant_id, code, type, value)
  values ('b1000000-0000-0000-0000-00000000000a', null, 'CITYWIDE', 'fixed', 500)
$q$, '42501', null, 'aal2 city admin cannot INSERT a city-wide coupon directly');

with u as (
  update public.coupons set value = 99 where id = 'cc000000-0000-0000-0000-000000000002' returning 1
)
select is((select count(*) from u), 0::bigint,
  'aal2 city admin cannot UPDATE a city-wide coupon directly');

select throws_ok($q$
  insert into public.promotions (restaurant_id, title_ar, discount_type, value)
  values ('f1000000-0000-0000-0000-000000000001', 'عرض المدينة', 'percent', 5)
$q$, '42501', null, 'aal2 city admin cannot INSERT a promotion directly');

with u as (
  update public.restaurants set name_ar = 'اسم من الإدارة'
  where id = 'f1000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 0::bigint,
  'aal2 city admin cannot rewrite a restaurant profile directly');

with u as (
  update public.restaurant_applications set status = 'rejected'
  where id = 'ae000000-0000-0000-0000-000000000072' returning 1
)
select is((select count(*) from u), 0::bigint,
  'aal2 city admin cannot decide an application directly');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select throws_ok($q$
  insert into public.restaurant_members (restaurant_id, user_id, role)
  values ('f1000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'owner')
$q$, '42501', null, 'aal2 super admin cannot join a restaurant team directly');

select throws_ok($q$
  insert into public.restaurant_invites (restaurant_id, email, role, token_hash, expires_at)
  values ('f1000000-0000-0000-0000-000000000001', 'x@example.test', 'staff',
          repeat('b', 64), now() + interval '1 day')
$q$, '42501', null, 'aal2 super admin cannot issue an invite directly');

-- ── 3 · The RPC layer: capability, scope, assurance, audit ─────────────────

-- aal1: the role is right, the factor is missing.
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select throws_ok($q$
  select public.admin_save_zone(null::uuid, 'b1000000-0000-0000-0000-00000000000a', 'منطقة', 900::bigint, 0::bigint, 10::smallint, 20::smallint, true, null::jsonb)
$q$, '42501', 'MFA_REQUIRED', 'aal1 city admin cannot add a zone through the RPC');

select throws_ok($q$
  select public.admin_set_setting('orders.coupon_enabled', 'b1000000-0000-0000-0000-00000000000a', 'false'::jsonb)
$q$, '42501', 'MFA_REQUIRED', 'aal1 city admin cannot write a setting through the RPC');

select throws_ok($q$
  select public.admin_approve_restaurant('f1000000-0000-0000-0000-000000000001', false, null)
$q$, '42501', 'MFA_REQUIRED', 'aal1 city admin cannot suspend a restaurant through the RPC');

select throws_ok($q$
  select public.admin_review_restaurant_application('ae000000-0000-0000-0000-000000000072', true, null)
$q$, '42501', 'MFA_REQUIRED', 'aal1 city admin cannot decide an application through the RPC');

select throws_ok($q$
  select public.admin_save_coupon(null::uuid, 'b1000000-0000-0000-0000-00000000000a', 'P72', 'percent', 10::bigint, 0::bigint, null::bigint, now(), null, null, null, true)
$q$, '42501', 'MFA_REQUIRED', 'aal1 city admin cannot save a coupon through the RPC');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select throws_ok($q$
  select public.admin_grant_role('c1000000-0000-0000-0000-000000000001', 'admin', 'b1000000-0000-0000-0000-00000000000a')
$q$, '42501', 'MFA_REQUIRED', 'aal1 super admin cannot grant a role through the RPC');

select throws_ok($q$
  select public.admin_revoke_role('a1000000-0000-0000-0000-000000000001', 'admin', 'b1000000-0000-0000-0000-00000000000a')
$q$, '42501', 'MFA_REQUIRED', 'aal1 super admin cannot revoke a role through the RPC');

select throws_ok($q$
  select public.admin_set_blocked('c1000000-0000-0000-0000-000000000001', true)
$q$, '42501', 'MFA_REQUIRED', 'aal1 super admin cannot block an account through the RPC');

-- aal2, inside the city: the capability works and leaves a trail.
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_save_zone(
     null::uuid, 'b1000000-0000-0000-0000-00000000000a', 'منطقة الإدارة',
     1200::bigint, 0::bigint, 15::smallint, 25::smallint, true, null::jsonb
   ) ->> 'name_ar'),
  'منطقة الإدارة', 'aal2 city admin adds a zone through the RPC');

select is((
  select count(*) from public.coverage_zones
  where name_ar = 'منطقة الإدارة' and city_id = 'b1000000-0000-0000-0000-00000000000a'
), 1::bigint, 'the zone exists after the RPC');

select ok((
  select count(*) from public.audit_log
  where entity_type = 'coverage_zones'
    and actor_id = 'a1000000-0000-0000-0000-000000000001'
) >= 1, 'the zone write is audited with the acting admin');

select is(
  (select public.admin_set_setting(
     'orders.coupon_enabled', 'b1000000-0000-0000-0000-00000000000a', 'false'::jsonb
   ) ->> 'value'),
  'false', 'aal2 city admin writes a city setting through the RPC');

select is((
  select value from public.settings
  where key = 'orders.coupon_enabled' and city_id = 'b1000000-0000-0000-0000-00000000000a'
), 'false'::jsonb, 'the setting changed after the RPC');

select is(
  (select public.admin_approve_restaurant('f1000000-0000-0000-0000-000000000001', false, 'إيقاف') ->> 'status'),
  'suspended', 'aal2 city admin suspends a restaurant through the RPC');

select is((
  select count(*) from public.audit_log
  where entity_id = 'f1000000-0000-0000-0000-000000000001'
    and actor_id = 'a1000000-0000-0000-0000-000000000001'
    and action = 'restaurant.suspend'
), 1::bigint, 'the suspension is audited with the acting admin');

select is(
  (select public.admin_review_restaurant_application('ae000000-0000-0000-0000-000000000072', true, 'مرحبًا') ->> 'status'),
  'approved', 'aal2 city admin approves an application through the RPC');

select is((
  select count(*) from public.restaurants r
  join public.restaurant_applications a on a.restaurant_id = r.id
  where a.id = 'ae000000-0000-0000-0000-000000000072'
), 1::bigint, 'approval created the restaurant');

select is(
  (select public.admin_save_coupon(
     null::uuid, 'b1000000-0000-0000-0000-00000000000a', 'P72CITY', 'percent',
     10::bigint, 0::bigint, null::bigint, now(), null, null, null, true
   ) ->> 'code'),
  'P72CITY', 'aal2 city admin creates a city-wide coupon through the RPC');

select is((
  select count(*) from public.coupons
  where code = 'P72CITY' and restaurant_id is null
), 1::bigint, 'the city-wide coupon exists after the RPC');

-- aal2, outside the city: refused, and nothing changes.
select throws_ok($q$
  select public.admin_save_zone(null::uuid, 'b2000000-0000-0000-0000-00000000000b', 'منطقة دخيلة', 900::bigint, 0::bigint, 10::smallint, 20::smallint, true, null::jsonb)
$q$, '42501', 'FORBIDDEN', 'aal2 city admin cannot add a zone to another city');

select throws_ok($q$
  select public.admin_set_setting('orders.coupon_enabled', 'b2000000-0000-0000-0000-00000000000b', 'true'::jsonb)
$q$, '42501', 'FORBIDDEN', 'aal2 city admin cannot write another city setting');

select throws_ok($q$
  select public.admin_approve_restaurant('f2000000-0000-0000-0000-000000000002', false, null)
$q$, '42501', 'FORBIDDEN', 'aal2 city admin cannot suspend another city restaurant');

select throws_ok($q$
  select public.admin_review_restaurant_application('ae000000-0000-0000-0000-000000000073', true, null)
$q$, '42501', 'FORBIDDEN', 'aal2 city admin cannot decide another city application');

select throws_ok($q$
  select public.admin_save_coupon(null::uuid, 'b2000000-0000-0000-0000-00000000000b', 'P72B', 'percent', 10::bigint, 0::bigint, null::bigint, now(), null, null, null, true)
$q$, '42501', 'FORBIDDEN', 'aal2 city admin cannot create a coupon for another city');

reset role;
set local request.jwt.claims = '';

select is((
  select count(*) from public.restaurants
  where id = 'f2000000-0000-0000-0000-000000000002' and status = 'active'
), 1::bigint, 'the refused cross-city suspension changed nothing');

select is((
  select count(*) from public.restaurant_applications
  where id = 'ae000000-0000-0000-0000-000000000073' and status = 'pending'
), 1::bigint, 'the refused cross-city decision changed nothing');

select is((
  select count(*) from public.audit_log
  where entity_id in ('f2000000-0000-0000-0000-000000000002',
                      'ae000000-0000-0000-0000-000000000073')
    and actor_id = 'a1000000-0000-0000-0000-000000000001'
), 0::bigint, 'a refused cross-city write leaves no audit row');

-- Platform-scope RPCs stay closed to a city admin even at aal2.
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select throws_ok($q$
  select public.admin_set_blocked('c1000000-0000-0000-0000-000000000001', true)
$q$, '42501', 'FORBIDDEN', 'aal2 city admin cannot block an account');

select throws_ok($q$
  select public.admin_grant_role('c2000000-0000-0000-0000-000000000002', 'admin', 'b2000000-0000-0000-0000-00000000000b')
$q$, '42501', 'FORBIDDEN', 'aal2 city admin cannot grant a platform role');

-- Super admin at aal2: the platform capabilities that remain.
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_grant_role('c2000000-0000-0000-0000-000000000002', 'admin', 'b2000000-0000-0000-0000-00000000000b') ->> 'ok'),
  'true', 'aal2 super admin grants a role through the RPC');

select is((
  select count(*) from public.user_platform_roles
  where user_id = 'c2000000-0000-0000-0000-000000000002' and role = 'admin'
), 1::bigint, 'the granted role exists');

select ok((
  select count(*) from public.audit_log
  where actor_id = '50000000-0000-0000-0000-000000000001'
    and entity_type = 'user_platform_roles'
) >= 1, 'the role grant is audited');

select is(
  (select public.admin_revoke_role('c2000000-0000-0000-0000-000000000002', 'admin', 'b2000000-0000-0000-0000-00000000000b') ->> 'ok'),
  'true', 'aal2 super admin revokes a role through the RPC');

select is((
  select count(*) from public.user_platform_roles
  where user_id = 'c2000000-0000-0000-0000-000000000002' and role = 'admin'
), 0::bigint, 'the revoked role is gone');

select throws_ok($q$
  select public.admin_revoke_role('50000000-0000-0000-0000-000000000001', 'super_admin', null)
$q$, '22023', 'CANNOT_REVOKE_SELF', 'a super admin cannot revoke their own super_admin row');

select throws_ok($q$
  select public.admin_revoke_role('c2000000-0000-0000-0000-000000000002', 'customer', null)
$q$, '22023', 'INVALID_ROLE', 'the baseline customer role cannot be revoked');

select is(
  (select public.admin_set_blocked('c2000000-0000-0000-0000-000000000002', true) ->> 'is_blocked'),
  'true', 'aal2 super admin blocks an account through the RPC');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';

select is((select count(*) from public.profiles where id = 'c2000000-0000-0000-0000-000000000002'),
  0::bigint, 'a blocked account loses its own scope');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_set_city_active('b2000000-0000-0000-0000-00000000000b', false) ->> 'is_active'),
  'false', 'aal2 super admin deactivates a city through the RPC');

-- ── 4 · Merchant, staff, applicant and customer paths are untouched ────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

with u as (
  update public.restaurants set name_ar = 'مطعم أ الجديد'
  where id = 'f1000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 1::bigint, 'the owner still edits their restaurant profile');

with u as (
  insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres)
  values ('f1000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000001',
          'طبق جديد', 2500) returning 1
)
select is((select count(*) from u), 1::bigint, 'the owner still adds a menu item');

with u as (
  insert into public.restaurant_invites (restaurant_id, email, role, token_hash, expires_at)
  values ('f1000000-0000-0000-0000-000000000001', 'staff@example.test', 'staff',
          repeat('c', 64), now() + interval '1 day') returning 1
)
select is((select count(*) from u), 1::bigint, 'the owner still invites staff');

with u as (
  delete from public.restaurant_invites
  where restaurant_id = 'f1000000-0000-0000-0000-000000000001'
    and email = 'staff@example.test' returning 1
)
select is((select count(*) from u), 1::bigint, 'the owner still revokes an invite');

with u as (
  insert into public.coupons (city_id, restaurant_id, code, type, value)
  values ('b1000000-0000-0000-0000-00000000000a', 'f1000000-0000-0000-0000-000000000001',
          'OWNER10', 'percent', 10) returning 1
)
select is((select count(*) from u), 1::bigint, 'the owner still creates their own coupon');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated"}';

with u as (
  insert into public.restaurant_members (restaurant_id, user_id, role)
  values ('f1000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000002', 'staff')
  returning 1
)
select is((select count(*) from u), 1::bigint, 'the manager still adds a team member');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

select throws_ok($q$
  insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres)
  values ('f1000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000001', 'طبق', 100)
$q$, '42501', null, 'staff still cannot write the menu');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c3000000-0000-0000-0000-000000000003","role":"authenticated"}';

with u as (
  update public.restaurant_applications set status = 'withdrawn', decided_at = now()
  where id = 'ae000000-0000-0000-0000-000000000074' returning 1
)
select is((select count(*) from u), 1::bigint, 'the applicant still withdraws their own application');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

with u as (
  update public.profiles set full_name = 'عميل أ المحدث'
  where id = 'c1000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 1::bigint, 'the customer still edits their own profile');

with u as (
  update public.profiles set full_name = 'تعديل الغير'
  where id = 'c2000000-0000-0000-0000-000000000002' returning 1
)
select is((select count(*) from u), 0::bigint, 'the customer still cannot edit another profile');

select throws_ok($q$
  insert into public.coverage_zones (city_id, name_ar, delivery_fee_piastres)
  values ('b1000000-0000-0000-0000-00000000000a', 'منطقة عميل', 900)
$q$, '42501', null, 'the customer cannot write administrative tables');

select * from finish();
rollback;
