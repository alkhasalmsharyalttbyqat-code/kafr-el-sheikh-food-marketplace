-- P7 hardening: the second factor is required by the token, not by enrolment.
-- Every privileged entry point is exercised: the twelve admin RPCs, the two order
-- RPCs on their admin scope, the customer-contact read and the helper itself.
begin;
\ir fixtures_rls.psql
select plan(54);

-- A pending application in city A so the review RPC has a row to act on.
insert into public.restaurant_applications (
  id, applicant_id, city_id, restaurant_name_ar, phone, address_text
) values (
  'af000000-0000-0000-0000-000000000001',
  'c1000000-0000-0000-0000-000000000001',
  'b1000000-0000-0000-0000-00000000000a',
  'مطعم طلب قديم', '01000000000', 'شارع أ'
);

-- ── A. City administrator, aal1, no factor: every admin entry point refuses ──
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة بلا عامل',
    1500::bigint, 3000::bigint, 15::smallint, 30::smallint)
$q$, '42501', 'MFA_REQUIRED', 'aal1: admin_save_zone is refused');

select throws_ok($q$
  select public.admin_set_zone_active('b1100000-0000-0000-0000-000000000001'::uuid, false)
$q$, '42501', 'MFA_REQUIRED', 'aal1: admin_set_zone_active is refused');

select throws_ok($q$
  select public.admin_save_coupon(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'NOMFA', 'percent', 10::bigint)
$q$, '42501', 'MFA_REQUIRED', 'aal1: admin_save_coupon is refused');

select throws_ok($q$
  select public.admin_set_coupon_active('cc000000-0000-0000-0000-000000000001'::uuid, false)
$q$, '42501', 'MFA_REQUIRED', 'aal1: admin_set_coupon_active is refused');

select throws_ok($q$
  select public.admin_set_setting(
    'orders.coupon_enabled', 'b1000000-0000-0000-0000-00000000000a'::uuid, 'false'::jsonb)
$q$, '42501', 'MFA_REQUIRED', 'aal1: admin_set_setting is refused');

select throws_ok($q$
  select public.admin_approve_restaurant('f3000000-0000-0000-0000-000000000003'::uuid, true, null)
$q$, '42501', 'MFA_REQUIRED', 'aal1: admin_approve_restaurant is refused');

select throws_ok($q$
  select public.admin_review_restaurant_application('af000000-0000-0000-0000-000000000001'::uuid, true, null)
$q$, '42501', 'MFA_REQUIRED', 'aal1: admin_review_restaurant_application is refused');

select throws_ok($q$
  select public.admin_city_stats('b1000000-0000-0000-0000-00000000000a'::uuid, 7)
$q$, '42501', 'MFA_REQUIRED', 'aal1: admin_city_stats is refused');

select throws_ok($q$
  select public.update_order_status('ee000000-0000-0000-0000-000000000001'::uuid, 'confirmed', null)
$q$, '42501', 'MFA_REQUIRED', 'aal1: update_order_status on the admin scope is refused');

select throws_ok($q$
  select public.cancel_order('ee000000-0000-0000-0000-000000000001'::uuid, 'إلغاء إداري')
$q$, '42501', 'MFA_REQUIRED', 'aal1: cancel_order on the admin scope is refused');

select throws_ok($q$
  select public.order_contact('ee000000-0000-0000-0000-000000000001'::uuid)
$q$, '42501', 'MFA_REQUIRED', 'aal1: order_contact on the admin scope is refused');

select throws_ok($q$
  select public.admin_set_city_active('b1000000-0000-0000-0000-00000000000a'::uuid, false)
$q$, '42501', 'FORBIDDEN', 'aal1: a city admin cannot activate cities');

select throws_ok($q$
  select public.admin_grant_role('c2000000-0000-0000-0000-000000000002'::uuid, 'customer', null)
$q$, '42501', 'FORBIDDEN', 'aal1: a city admin cannot grant platform roles');

select throws_ok($q$
  select public.admin_set_blocked('c2000000-0000-0000-0000-000000000002'::uuid, true)
$q$, '42501', 'FORBIDDEN', 'aal1: a city admin cannot block accounts');

select throws_ok($q$
  select public.admin_usage_snapshots(30)
$q$, '42501', 'FORBIDDEN', 'aal1: a city admin cannot read platform usage');

-- ── B. Super administrator, aal1, no factor: role passes, the factor does not ─
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select throws_ok($q$
  select public.admin_set_city_active('b2000000-0000-0000-0000-00000000000b'::uuid, false)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot activate cities');

select throws_ok($q$
  select public.admin_grant_role('c2000000-0000-0000-0000-000000000002'::uuid, 'customer', null)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot grant roles');

select throws_ok($q$
  select public.admin_set_blocked('c2000000-0000-0000-0000-000000000002'::uuid, true)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot block accounts');

select throws_ok($q$
  select public.admin_usage_snapshots(30)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot read platform usage');

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة مدير عام',
    1500::bigint, 3000::bigint, 15::smallint, 30::smallint)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot write a city zone');

select throws_ok($q$
  select public.admin_set_setting('orders.coupon_enabled', null, 'false'::jsonb)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot change a platform flag');

select throws_ok($q$
  select public.admin_city_stats('b1000000-0000-0000-0000-00000000000a'::uuid, 7)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot read city stats');

select throws_ok($q$
  select public.admin_approve_restaurant('f3000000-0000-0000-0000-000000000003'::uuid, true, null)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot approve a restaurant');

select throws_ok($q$
  select public.update_order_status('ee000000-0000-0000-0000-000000000001'::uuid, 'confirmed', null)
$q$, '42501', 'MFA_REQUIRED', 'aal1: super admin cannot move an order');

-- ── C. Enrolled administrator still on an aal1 token is refused ─────────────
reset role;

insert into auth.mfa_factors (
  id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret
) values (
  'fa000000-0000-0000-0000-000000000001',
  'a1000000-0000-0000-0000-000000000001',
  'totp', 'totp', 'verified', now(), now(), 'BASE32SECRET3232'
);

select is(
  (select count(*)::int from auth.mfa_factors
    where user_id = 'a1000000-0000-0000-0000-000000000001' and status = 'verified'),
  1, 'the city admin has one verified factor');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is(app.admin_mfa_ok(), false, 'a verified factor does not lift an aal1 token');

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة عامل قديم',
    1500::bigint, 3000::bigint, 15::smallint, 30::smallint)
$q$, '42501', 'MFA_REQUIRED', 'enrolled admin on aal1 is still refused');

-- ── D. Enrolled administrator with an aal2 token acts within city scope ─────
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(app.admin_mfa_ok(), true, 'an aal2 token passes the helper');

select is(
  (select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة العامل الثاني',
    1500::bigint, 3000::bigint, 15::smallint, 30::smallint) ->> 'name_ar'),
  'منطقة العامل الثاني', 'aal2: admin_save_zone writes');

select is(
  (select public.admin_set_zone_active(
    (select id from public.coverage_zones where name_ar = 'منطقة العامل الثاني'), false) ->> 'is_active'),
  'false', 'aal2: admin_set_zone_active writes');

select is(
  (select public.admin_save_coupon(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'MFA2', 'percent', 10::bigint) ->> 'code'),
  'MFA2', 'aal2: admin_save_coupon writes');

select is(
  (select public.admin_set_coupon_active(
    (select id from public.coupons where code = 'MFA2'), false) ->> 'is_active'),
  'false', 'aal2: admin_set_coupon_active writes');

select is(
  (select public.admin_set_setting(
    'orders.coupon_enabled', 'b1000000-0000-0000-0000-00000000000a'::uuid, 'false'::jsonb) ->> 'value'),
  'false', 'aal2: admin_set_setting writes a city override');

select is(
  (select public.admin_city_stats('b1000000-0000-0000-0000-00000000000a'::uuid, 7) ->> 'days'),
  '7', 'aal2: admin_city_stats reads');

select is(
  (select public.admin_approve_restaurant('f3000000-0000-0000-0000-000000000003'::uuid, true, null) ->> 'status'),
  'active', 'aal2: admin_approve_restaurant writes');

select is(
  (select public.admin_review_restaurant_application(
    'af000000-0000-0000-0000-000000000001'::uuid, true, null) ->> 'status'),
  'approved', 'aal2: admin_review_restaurant_application writes');

select is(
  (select public.update_order_status('ee000000-0000-0000-0000-000000000001'::uuid, 'confirmed', null) ->> 'status'),
  'confirmed', 'aal2: update_order_status moves an order on the admin scope');

select is(
  (select public.cancel_order('ee000000-0000-0000-0000-000000000001'::uuid, 'إلغاء إداري') ->> 'status'),
  'cancelled', 'aal2: cancel_order cancels on the admin scope');

select is(
  (select public.order_contact('ee000000-0000-0000-0000-000000000001'::uuid) ->> 'full_name'),
  'عميل أ', 'aal2: order_contact reveals the customer to the city admin');

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b2000000-0000-0000-0000-00000000000b'::uuid, 'منطقة خارج النطاق',
    1500::bigint, 3000::bigint, 15::smallint, 30::smallint)
$q$, '42501', 'FORBIDDEN', 'aal2 does not widen the city scope');

select throws_ok($q$
  select public.update_order_status('ee000000-0000-0000-0000-000000000003'::uuid, 'confirmed', null)
$q$, '42501', 'FORBIDDEN', 'aal2 does not widen the order scope');

select throws_ok($q$
  select public.admin_set_setting(
    'not.a.flag', 'b1000000-0000-0000-0000-00000000000a'::uuid, 'true'::jsonb)
$q$, '22023', 'SETTING_INVALID', 'aal2 still honours the settings allow-list');

-- ── E. Super administrator at aal2 ─────────────────────────────────────────
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_set_city_active('b2000000-0000-0000-0000-00000000000b'::uuid, false) ->> 'is_active'),
  'false', 'aal2: super admin activates and closes cities');

select is(
  (select public.admin_grant_role('c2000000-0000-0000-0000-000000000002'::uuid, 'customer', null) ->> 'ok'),
  'true', 'aal2: super admin grants roles');

select is(
  (select public.admin_set_blocked('c2000000-0000-0000-0000-000000000002'::uuid, true) ->> 'is_blocked'),
  'true', 'aal2: super admin blocks an account');

select is(
  (select public.admin_usage_snapshots(30)),
  '[]'::jsonb, 'aal2: super admin reads the usage history');

-- ── F. A customer, even at aal2, holds no admin capability ─────────────────
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(app.admin_mfa_ok(), true, 'the customer token is aal2 as well');

select throws_ok($q$
  select public.admin_city_stats('b1000000-0000-0000-0000-00000000000a'::uuid, 7)
$q$, '42501', 'FORBIDDEN', 'a customer cannot read city stats');

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة عميل',
    1500::bigint, 3000::bigint, 15::smallint, 30::smallint)
$q$, '42501', 'FORBIDDEN', 'a customer cannot write zones');

select throws_ok($q$
  select public.admin_set_city_active('b1000000-0000-0000-0000-00000000000a'::uuid, false)
$q$, '42501', 'FORBIDDEN', 'a customer cannot activate cities');

select throws_ok($q$
  select public.admin_usage_snapshots(30)
$q$, '42501', 'FORBIDDEN', 'a customer cannot read platform usage');

select throws_ok($q$
  select public.update_order_status('ee000000-0000-0000-0000-000000000002'::uuid, 'confirmed', null)
$q$, '42501', 'FORBIDDEN', 'a customer cannot move an order');

-- ── G. No session at all ───────────────────────────────────────────────────
set local request.jwt.claims = '';

select is(app.admin_mfa_ok(), false, 'an anonymous caller never passes the helper');

select throws_ok($q$
  select public.admin_city_stats('b1000000-0000-0000-0000-00000000000a'::uuid, 7)
$q$, '42501', 'AUTH_REQUIRED', 'an anonymous caller is told to sign in');

select * from finish();
rollback;
