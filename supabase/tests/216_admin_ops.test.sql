-- P7: admin console writes — city scope, audit trail, MFA gate, feature flags.
begin;
\ir fixtures_rls.psql
select plan(35);

-- ── City admin A works inside city A ────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة جديدة', 2000::bigint, 5000::bigint, 20::smallint, 45::smallint
  ) ->> 'name_ar'),
  'منطقة جديدة', 'a city admin creates a zone in their own city');

select is(
  (select delivery_fee_piastres from public.coverage_zones
    where city_id = 'b1000000-0000-0000-0000-00000000000a' and name_ar = 'منطقة جديدة'),
  2000::bigint, 'the zone fee is stored');

select is(
  (select count(*)::int from public.audit_log
    where action = 'admin.coverage_zones.insert'
      and entity_type = 'coverage_zones'
      and city_id = 'b1000000-0000-0000-0000-00000000000a'),
  1, 'the zone creation is audited with its city');

select is(
  (select actor_id from public.audit_log where action = 'admin.coverage_zones.insert'),
  'a1000000-0000-0000-0000-000000000001'::uuid, 'the audit row names the acting admin');

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b2000000-0000-0000-0000-00000000000b'::uuid, 'منطقة دخيلة', 1000::bigint, 0::bigint, 10::smallint, 20::smallint
  )
$q$, '42501', null, 'a city admin cannot create a zone in another city');

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة أ', 1000::bigint, 0::bigint, 10::smallint, 20::smallint
  )
$q$, '23505', null, 'a duplicate zone name is refused');

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة معطوبة', 1000::bigint, 0::bigint, 50::smallint, 10::smallint
  )
$q$, '22023', null, 'an inverted ETA window is refused');

-- ── Zone and coupon toggles ─────────────────────────────────────────────────
select is(
  (select public.admin_set_zone_active(
    (select id from public.coverage_zones where name_ar = 'منطقة جديدة'), false
  ) ->> 'is_active'),
  'false', 'a city admin suspends a zone without resending the row');

select is(
  (select is_active from public.coverage_zones where name_ar = 'منطقة جديدة'),
  false, 'the suspended zone is stored as inactive');

select throws_ok($q$
  select public.admin_set_zone_active('c9000000-0000-0000-0000-0000000000ff'::uuid, false)
$q$, 'P0002', null, 'toggling an unknown zone reports not found');

-- Restore the zone so the stats assertions below still see it as active.
select public.admin_set_zone_active(
  (select id from public.coverage_zones where name_ar = 'منطقة جديدة'), true);

-- ── Coupons ─────────────────────────────────────────────────────────────────
select is(
  (select public.admin_save_coupon(
    null, 'b1000000-0000-0000-0000-00000000000a', 'kfs20', 'percent', 20, 5000, 3000
  ) ->> 'code'),
  'KFS20', 'a city admin creates a city-wide coupon, code upper-cased');

select is(
  (select restaurant_id from public.coupons where code = 'KFS20'),
  null::uuid, 'the console coupon is city-wide, not tied to a restaurant');

select throws_ok($q$
  select public.admin_save_coupon(
    null, 'b1000000-0000-0000-0000-00000000000a', 'KFS20', 'percent', 10
  )
$q$, '23505', null, 'a duplicate coupon code is refused');

select throws_ok($q$
  select public.admin_save_coupon(
    null, 'b1000000-0000-0000-0000-00000000000a', 'BAD', 'percent', 150
  )
$q$, '22023', null, 'a percent above 100 is refused');

select throws_ok($q$
  select public.admin_save_coupon(
    null, 'b2000000-0000-0000-0000-00000000000b', 'OTHER', 'fixed', 500
  )
$q$, '42501', null, 'a city admin cannot create a coupon in another city');

select is(
  (select public.admin_save_coupon(
    (select id from public.coupons where code = 'KFS20'),
    'b1000000-0000-0000-0000-00000000000a', 'KFS20', 'percent', 20, 5000, 3000,
    null, null, null, null, false
  ) ->> 'is_active'),
  'false', 'a city admin can switch a coupon off');

select is(
  (select count(*)::int from public.audit_log
    where action = 'admin.coupons.update' and entity_type = 'coupons'),
  1, 'the coupon update is audited');

-- ── Coupon toggles ─────────────────────────────────────────────────────────
select is(
  (select public.admin_set_coupon_active(
    (select id from public.coupons where code = 'KFS20'), false
  ) ->> 'is_active'),
  'false', 'a city admin pauses a coupon');

select is(
  (select is_active from public.coupons where code = 'KFS20'),
  false, 'the paused coupon is stored as inactive');

select throws_ok($q$
  select public.admin_set_coupon_active('c9000000-0000-0000-0000-0000000000ff'::uuid, false)
$q$, 'P0002', null, 'toggling an unknown coupon reports not found');

-- ── Feature flags ───────────────────────────────────────────────────────────
select is(
  (select public.admin_set_setting(
    'orders.coupon_enabled', 'b1000000-0000-0000-0000-00000000000a', 'false'::jsonb
  ) ->> 'value'),
  'false', 'a city admin overrides a feature flag for their city');

select throws_ok($q$
  select public.admin_set_setting('orders.unknown_flag', 'b1000000-0000-0000-0000-00000000000a', 'true'::jsonb)
$q$, '22023', null, 'an unknown flag key is refused');

select throws_ok($q$
  select public.admin_set_setting('auth.phone_verification', 'b1000000-0000-0000-0000-00000000000a', 'true'::jsonb)
$q$, '22023', null, 'a paid provider cannot be switched on');

select throws_ok($q$
  select public.admin_set_setting('ui.show_promotions', null, 'true'::jsonb)
$q$, '42501', null, 'a city admin cannot write a platform-wide default');

-- ── Stats stay inside the city ──────────────────────────────────────────────
select is(
  (select public.admin_city_stats('b1000000-0000-0000-0000-00000000000a', 30) ->> 'active_zones'),
  '2', 'the city stats count only zones of that city');

select throws_ok($q$
  select public.admin_city_stats('b2000000-0000-0000-0000-00000000000b', 7)
$q$, '42501', null, 'a city admin cannot read another city stats');

-- ── Restaurant staff and other roles are locked out ─────────────────────────
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة المالك', 1000::bigint, 0::bigint, 10::smallint, 20::smallint
  )
$q$, '42501', null, 'a restaurant owner cannot manage zones');

-- ── Super admin: cities and platform reads ──────────────────────────────────
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_set_city_active('b2000000-0000-0000-0000-00000000000b', false) ->> 'changed'),
  'true', 'a super admin closes a city');

select is(
  (select is_active from public.cities where id = 'b2000000-0000-0000-0000-00000000000b'),
  false, 'the city is closed');

select is(
  (select count(*)::int from public.audit_log
    where action = 'admin.cities.update' and entity_id = 'b2000000-0000-0000-0000-00000000000b'),
  1, 'closing a city is audited');

select is(
  jsonb_typeof(public.admin_usage_snapshots(10)),
  'array', 'a super admin reads the free-tier usage snapshots');

-- ── MFA gate ────────────────────────────────────────────────────────────────
reset role;
insert into auth.mfa_factors (
  id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at
)
values (
  'c1000000-0000-0000-0000-000000000001',
  'a1000000-0000-0000-0000-000000000001',
  'totp',
  'totp',
  'verified',
  'JBSWY3DPEHPK3PXP',
  now(),
  now()
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select throws_ok($q$
  select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة بلا عامل ثانٍ', 1000::bigint, 0::bigint, 10::smallint, 20::smallint
  )
$q$, '42501', 'MFA_REQUIRED', 'an enrolled admin on an aal1 token is refused');

-- The account RPCs answer to a super admin, so the enrolled factor has to sit on
-- that account for this pair.
reset role;
insert into auth.mfa_factors (
  id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at
)
values (
  'c1000000-0000-0000-0000-000000000002',
  '50000000-0000-0000-0000-000000000001',
  'totp',
  'totp',
  'verified',
  'JBSWY3DPEHPK3PXP',
  now(),
  now()
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select throws_ok($q$
  select public.admin_grant_role(
    'a1000000-0000-0000-0000-000000000003'::uuid, 'admin', 'b1000000-0000-0000-0000-00000000000a'::uuid
  )
$q$, '42501', 'MFA_REQUIRED', 'granting a role needs the second factor too');

select throws_ok($q$
  select public.admin_set_blocked('a1000000-0000-0000-0000-000000000003'::uuid, true)
$q$, '42501', 'MFA_REQUIRED', 'blocking an account needs the second factor too');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_save_zone(
    null::uuid, 'b1000000-0000-0000-0000-00000000000a'::uuid, 'منطقة بالعامل الثاني', 1000::bigint, 0::bigint, 10::smallint, 20::smallint
  ) ->> 'name_ar'),
  'منطقة بالعامل الثاني', 'the same admin passes after the TOTP challenge');

select * from finish();
rollback;
