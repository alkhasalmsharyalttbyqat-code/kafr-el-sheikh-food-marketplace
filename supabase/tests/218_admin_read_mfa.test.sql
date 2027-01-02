-- Administrative reads: role is not enough, the token must be aal2.
--
-- Every policy touched by 20261226120000_admin_read_mfa.sql is exercised twice —
-- once with an aal1 token (nothing administrative), once with aal2 (the city
-- scope still applies). Merchant, staff, customer and anonymous branches are
-- checked in the same run so the gate cannot be "fixed" by widening them.

begin;
\ir fixtures_rls.psql

-- Extra rows that only exist for this file: an inactive city, an inactive zone,
-- an application waiting for a decision, and merchant data on the draft
-- restaurant (which no public policy exposes).
insert into public.cities (id, code, name_ar, is_active) values
  ('b3000000-0000-0000-0000-00000000000c', 'rls-city-off', 'مدينة معطلة', false);

insert into public.coverage_zones (id, city_id, name_ar, delivery_fee_piastres, is_active) values
  ('b1200000-0000-0000-0000-000000000009', 'b1000000-0000-0000-0000-00000000000a', 'منطقة معطلة', 2500, false),
  ('b2200000-0000-0000-0000-000000000008', 'b2000000-0000-0000-0000-00000000000b', 'منطقة معطلة ب', 2500, false);

insert into public.governorates (id, code, name_ar, is_active) values
  ('90000000-0000-0000-0000-000000000008', 'rls-gov-active', 'محافظة نشطة', true),
  ('90000000-0000-0000-0000-000000000009', 'rls-gov-off', 'محافظة معطلة', false);

insert into public.restaurant_invites (id, restaurant_id, email, role, token_hash, expires_at)
values ('d9000000-0000-0000-0000-000000000009', 'f1000000-0000-0000-0000-000000000001',
        'invite@example.test', 'staff', repeat('a', 64), now() + interval '1 day');

insert into public.restaurant_applications (
  id, city_id, applicant_id, restaurant_name_ar, phone, address_text, status
) values
  ('ae000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-00000000000a',
   'c1000000-0000-0000-0000-000000000001', 'مطعم قيد المراجعة', '01000000000', 'شارع أ', 'pending');

insert into public.restaurant_hours (restaurant_id, day_of_week, open_time, close_time) values
  ('f3000000-0000-0000-0000-000000000003', 1, '09:00', '23:00');

insert into public.menu_categories (id, restaurant_id, name_ar) values
  ('aa000000-0000-0000-0000-000000000003', 'f3000000-0000-0000-0000-000000000003', 'أطباق مسودة');

insert into public.menu_items (id, restaurant_id, category_id, name_ar, price_piastres) values
  ('ab000000-0000-0000-0000-000000000003', 'f3000000-0000-0000-0000-000000000003',
   'aa000000-0000-0000-0000-000000000003', 'طبق مسودة', 1200);

insert into public.option_groups (id, menu_item_id, name_ar, min_select, max_select) values
  ('af000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000003', 'إضافات', 0, 1);

insert into public.option_choices (id, group_id, name_ar, price_delta_piastres) values
  ('a9000000-0000-0000-0000-000000000001', 'af000000-0000-0000-0000-000000000001', 'جبنة', 500);

insert into public.promotions (id, restaurant_id, title_ar, discount_type, value, is_active) values
  ('a8000000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000003', 'عرض مسودة', 'percent', 10, false);

insert into public.restaurant_members (id, restaurant_id, user_id, role) values
  ('d5000000-0000-0000-0000-000000000005', 'f3000000-0000-0000-0000-000000000003',
   'e4000000-0000-0000-0000-000000000004', 'owner');

select plan(78);

-- ── The helpers answer only for aal2 ────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is(app.is_city_admin_mfa('b1000000-0000-0000-0000-00000000000a'), false,
  'aal1 city admin is not an administrative reader');
select is(app.is_super_admin_mfa(), false,
  'aal1 city admin is not a platform administrative reader');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(app.is_city_admin_mfa('b1000000-0000-0000-0000-00000000000a'), true,
  'aal2 city admin is an administrative reader of their city');
select is(app.is_city_admin_mfa('b2000000-0000-0000-0000-00000000000b'), false,
  'aal2 city admin stays inside their city');
select is(app.is_super_admin_mfa(), false,
  'aal2 city admin is not a platform administrative reader');

reset role;
set local request.jwt.claims = '';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select is(app.is_city_admin_mfa('b1000000-0000-0000-0000-00000000000a'), false,
  'anonymous visitors are never administrative readers');

-- ── audit_log ───────────────────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.audit_log where action = 'manual.check'), 0::bigint,
  'aal1 city admin reads no audit rows');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.audit_log
            where action = 'manual.check' and city_id = 'b1000000-0000-0000-0000-00000000000a'), 1::bigint,
  'aal2 city admin reads the audit rows of their city');
select is((select count(*) from public.audit_log
            where action = 'manual.check' and city_id is null), 0::bigint,
  'aal2 city admin still cannot read platform audit rows');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.audit_log where action = 'manual.check'), 0::bigint,
  'aal1 super admin reads no audit rows');

set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.audit_log where action = 'manual.check'), 2::bigint,
  'aal2 super admin reads every audit row');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.audit_log where action = 'manual.check'), 0::bigint,
  'customer reads no audit rows');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

select is((select count(*) from public.audit_log where action = 'manual.check'), 0::bigint,
  'staff reads no audit rows');

-- ── orders ──────────────────────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 city admin reads no city orders');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002')), 2::bigint,
  'aal2 city admin reads the orders of their city');
select is((select count(*) from public.orders
            where id = 'ee000000-0000-0000-0000-000000000003'), 0::bigint,
  'aal2 city admin cannot read orders of another city');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002')), 1::bigint,
  'customer still reads their own order without a second factor');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002')), 2::bigint,
  'staff still reads the orders of their restaurant without a second factor');
select is((select count(*) from public.orders
            where id = 'ee000000-0000-0000-0000-000000000003'), 0::bigint,
  'staff cannot read orders of another restaurant');

-- ── profiles ────────────────────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.profiles
            where id in ('c1000000-0000-0000-0000-000000000001',
                         'c2000000-0000-0000-0000-000000000002')), 0::bigint,
  'aal1 city admin reads no customer profiles');
select is((select count(*) from public.profiles
            where id in ('c1000000-0000-0000-0000-000000000001',
                         'c2000000-0000-0000-0000-000000000002',
                         'e4000000-0000-0000-0000-000000000004')), 0::bigint,
  'aal1 city admin reads no profile outside their own');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.profiles
            where id in ('c1000000-0000-0000-0000-000000000001',
                         'c2000000-0000-0000-0000-000000000002')), 2::bigint,
  'aal2 city admin reads the customers who ordered in their city');
select is((select count(*) from public.profiles
            where id = 'e4000000-0000-0000-0000-000000000004'), 0::bigint,
  'aal2 city admin cannot read users from another city');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.profiles
            where id in ('c1000000-0000-0000-0000-000000000001',
                         'c2000000-0000-0000-0000-000000000002',
                         'e4000000-0000-0000-0000-000000000004')), 0::bigint,
  'aal1 super admin reads no other profile');

set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.profiles
            where id in ('c1000000-0000-0000-0000-000000000001',
                         'c2000000-0000-0000-0000-000000000002',
                         'e4000000-0000-0000-0000-000000000004')), 3::bigint,
  'aal2 super admin reads every profile');

-- ── restaurant applications ─────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.restaurant_applications
            where id = 'ae000000-0000-0000-0000-000000000001'), 0::bigint,
  'aal1 city admin reads no applications');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.restaurant_applications
            where id = 'ae000000-0000-0000-0000-000000000001'), 1::bigint,
  'aal2 city admin reads the applications of their city');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.restaurant_applications
            where id = 'ae000000-0000-0000-0000-000000000001'), 0::bigint,
  'aal2 city admin cannot read applications of another city');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.restaurant_applications
            where id = 'ae000000-0000-0000-0000-000000000001'), 1::bigint,
  'applicant still reads their own application without a second factor');

-- ── governorates ────────────────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is(app.is_super_admin_mfa(), false,
  'aal1 super admin is not a platform administrative reader');
select is((select count(*) from public.governorates
            where id = '90000000-0000-0000-0000-000000000009'), 0::bigint,
  'aal1 super admin cannot read the inactive governorate');

set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(app.is_super_admin_mfa(), true,
  'aal2 super admin is a platform administrative reader');
select is((select count(*) from public.governorates
            where id = '90000000-0000-0000-0000-000000000009'), 1::bigint,
  'aal2 super admin reads the inactive governorate');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.governorates
            where id = '90000000-0000-0000-0000-000000000008'), 1::bigint,
  'ordinary authenticated user reads the active governorate');
select is((select count(*) from public.governorates
            where id = '90000000-0000-0000-0000-000000000009'), 0::bigint,
  'ordinary authenticated user cannot read the inactive governorate');

-- ── cities ──────────────────────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select is((select count(*) from public.cities
            where id in ('b1000000-0000-0000-0000-00000000000a',
                         'b2000000-0000-0000-0000-00000000000b',
                         'b3000000-0000-0000-0000-00000000000c')), 2::bigint,
  'anonymous visitors see only active cities');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.cities
            where id in ('b1000000-0000-0000-0000-00000000000a',
                         'b2000000-0000-0000-0000-00000000000b',
                         'b3000000-0000-0000-0000-00000000000c')), 2::bigint,
  'aal1 city admin sees only active cities');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.cities
            where id = 'b3000000-0000-0000-0000-00000000000c'), 0::bigint,
  'aal2 city admin does not gain a city they do not administer');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.cities
            where id = 'b3000000-0000-0000-0000-00000000000c'), 0::bigint,
  'aal1 super admin does not see the inactive city');

set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.cities
            where id = 'b3000000-0000-0000-0000-00000000000c'), 1::bigint,
  'aal2 super admin sees the inactive city');

-- ── coverage zones ──────────────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select is((select count(*) from public.coverage_zones
            where id in ('b1100000-0000-0000-0000-000000000001',
                         'b2200000-0000-0000-0000-000000000002',
                         'b1200000-0000-0000-0000-000000000009')), 2::bigint,
  'anonymous visitors see only active zones');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.coverage_zones
            where id in ('b1100000-0000-0000-0000-000000000001',
                         'b2200000-0000-0000-0000-000000000002',
                         'b1200000-0000-0000-0000-000000000009')), 2::bigint,
  'aal1 city admin sees only active zones');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.coverage_zones
            where id in ('b1100000-0000-0000-0000-000000000001',
                         'b1200000-0000-0000-0000-000000000009')), 2::bigint,
  'aal2 city admin sees the inactive zone of their city');
select is((select count(*) from public.coverage_zones
            where id = 'b2200000-0000-0000-0000-000000000008'), 0::bigint,
  'aal2 city admin does not gain an inactive zone of another city');

-- ── settings ────────────────────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.settings
            where key in ('features.rls_test', 'features.city_test')), 1::bigint,
  'customer sees the global defaults only');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.settings
            where key in ('features.rls_test', 'features.city_test')), 1::bigint,
  'aal1 city admin sees the global defaults only');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.settings
            where key in ('features.rls_test', 'features.city_test')), 2::bigint,
  'aal2 city admin sees the city overrides');

-- ── user platform roles ─────────────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.user_platform_roles
            where user_id in ('a1000000-0000-0000-0000-000000000001',
                              'a2000000-0000-0000-0000-000000000002')), 0::bigint,
  'aal1 super admin sees no other administrator role rows');

set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.user_platform_roles
            where user_id in ('a1000000-0000-0000-0000-000000000001',
                              'a2000000-0000-0000-0000-000000000002',
                              '50000000-0000-0000-0000-000000000001')
              and role in ('admin', 'super_admin')), 3::bigint,
  'aal2 super admin sees every role row');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.user_platform_roles
            where user_id = 'c1000000-0000-0000-0000-000000000001'), 1::bigint,
  'customer still reads only their own role rows');

-- ── restaurants and merchant data ───────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select is((select count(*) from public.restaurants
            where id = 'f3000000-0000-0000-0000-000000000003'), 0::bigint,
  'anonymous visitors never see a draft restaurant');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.restaurants
            where id = 'f3000000-0000-0000-0000-000000000003'), 0::bigint,
  'aal1 city admin does not see the draft restaurant of their city');
select is((select count(*) from public.menu_items
            where restaurant_id = 'f3000000-0000-0000-0000-000000000003'), 0::bigint,
  'aal1 city admin does not see the draft menu');
select is((select count(*) from public.restaurant_hours
            where restaurant_id = 'f3000000-0000-0000-0000-000000000003'), 0::bigint,
  'aal1 city admin does not see the draft opening hours');
select is((select count(*) from public.promotions
            where id = 'a8000000-0000-0000-0000-000000000001'), 0::bigint,
  'aal1 city admin does not see an inactive promotion');
select is((select count(*) from public.restaurant_members
            where restaurant_id = 'f3000000-0000-0000-0000-000000000003'), 0::bigint,
  'aal1 city admin does not see the staff of a draft restaurant');
select is((select count(*) from public.coupons
            where id in ('cc000000-0000-0000-0000-000000000001',
                         'cc000000-0000-0000-0000-000000000002')), 0::bigint,
  'aal1 city admin does not see city-wide coupons');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.restaurants
            where id = 'f3000000-0000-0000-0000-000000000003'), 1::bigint,
  'aal2 city admin sees the draft restaurant of their city');
select is((select count(*) from public.menu_categories
            where restaurant_id = 'f3000000-0000-0000-0000-000000000003'), 1::bigint,
  'aal2 city admin sees the draft menu categories');
select is((select count(*) from public.menu_items
            where restaurant_id = 'f3000000-0000-0000-0000-000000000003'), 1::bigint,
  'aal2 city admin sees the draft menu items');
select is((select count(*) from public.option_groups
            where menu_item_id = 'ab000000-0000-0000-0000-000000000003'), 1::bigint,
  'aal2 city admin sees the draft option groups');
select is((select count(*) from public.option_choices
            where group_id = 'af000000-0000-0000-0000-000000000001'), 1::bigint,
  'aal2 city admin sees the draft option choices');
select is((select count(*) from public.restaurant_hours
            where restaurant_id = 'f3000000-0000-0000-0000-000000000003'), 1::bigint,
  'aal2 city admin sees the draft opening hours');
select is((select count(*) from public.promotions
            where id = 'a8000000-0000-0000-0000-000000000001'), 1::bigint,
  'aal2 city admin sees an inactive promotion');
select is((select count(*) from public.restaurant_members
            where restaurant_id = 'f3000000-0000-0000-0000-000000000003'), 1::bigint,
  'aal2 city admin sees the staff of a draft restaurant');
select is((select count(*) from public.coupons
            where id = 'cc000000-0000-0000-0000-000000000002'), 1::bigint,
  'aal2 city admin sees city-wide coupons');
select is((select count(*) from public.coupons
            where id in ('cc000000-0000-0000-0000-000000000001',
                         'cc000000-0000-0000-0000-000000000002')), 2::bigint,
  'aal2 city admin sees every coupon of their city');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.coupons
            where id in ('cc000000-0000-0000-0000-000000000001',
                         'cc000000-0000-0000-0000-000000000002')), 0::bigint,
  'aal2 city admin sees no coupons from another city');
select is((select count(*) from public.restaurant_members
            where restaurant_id = 'f3000000-0000-0000-0000-000000000003'), 0::bigint,
  'aal2 city admin sees no staff from another city');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.restaurant_members
            where restaurant_id = 'f1000000-0000-0000-0000-000000000001'), 3::bigint,
  'restaurant owner still reads their own team without a second factor');
select is((select count(*) from public.coupons
            where id in ('cc000000-0000-0000-0000-000000000001',
                         'cc000000-0000-0000-0000-000000000002')), 1::bigint,
  'restaurant owner still reads their own coupon without a second factor');

-- ── storage: private documents ──────────────────────────────────────────────

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from storage.objects where bucket_id = 'private-docs'), 0::bigint,
  'aal1 city admin reads no private documents');

set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from storage.objects
            where name = 'restaurants/f1000000-0000-0000-0000-000000000001/docs/licence.pdf'), 1::bigint,
  'aal2 city admin reads the private documents of their city');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';

select is((select count(*) from storage.objects where bucket_id = 'private-docs'), 0::bigint,
  'aal2 city admin reads no private documents from another city');

reset role;
set local request.jwt.claims = '';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select is((select count(*) from storage.objects where bucket_id = 'private-docs'), 0::bigint,
  'anonymous visitors read no private documents');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.restaurant_invites
            where id = 'd9000000-0000-0000-0000-000000000009'), 0::bigint,
  'aal1 super admin reads no restaurant invites');

set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.restaurant_invites
            where id = 'd9000000-0000-0000-0000-000000000009'), 1::bigint,
  'aal2 super admin reads restaurant invites');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.restaurant_invites
            where id = 'd9000000-0000-0000-0000-000000000009'), 1::bigint,
  'restaurant manager still reads their invites without a second factor');

select * from finish();
rollback;
