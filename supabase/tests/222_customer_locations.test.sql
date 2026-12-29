-- P8.1A: the customer's location directory. list_public_locations is the only
-- read path the phone uses to offer governorates, cities and zones, and
-- list_city_restaurants must keep refusing a zone that does not belong to the
-- chosen city or is no longer active.
begin;
\ir fixtures_rls.psql
select plan(18);

-- ── Before a governorate is assigned, the fixture cities are invisible ─────
select is(
  (select count(*) from public.list_public_locations()
   where city_code in ('rls-city-a', 'rls-city-b')),
  0::bigint,
  'a city without a governorate is not offered to customers');

-- ── Two governorates, one city each ────────────────────────────────────────
insert into public.governorates (id, code, name_ar) values
  ('90000000-0000-0000-0000-000000000001', 'rls-gov-a', 'محافظة أ'),
  ('90000000-0000-0000-0000-000000000002', 'rls-gov-b', 'محافظة ب');

update public.cities set governorate_id = '90000000-0000-0000-0000-000000000001'
where id = 'b1000000-0000-0000-0000-00000000000a';
update public.cities set governorate_id = '90000000-0000-0000-0000-000000000002'
where id = 'b2000000-0000-0000-0000-00000000000b';

set local role anon;

select is(
  (select count(*) from public.list_public_locations()
   where governorate_code in ('rls-gov-a', 'rls-gov-b')),
  2::bigint,
  'anonymous customers see one row per active zone of the two active cities');

select is(
  (select zone_name_ar from public.list_public_locations()
   where zone_id = 'b1100000-0000-0000-0000-000000000001'),
  'منطقة أ',
  'the zone name comes back for the zone the customer picked');

select is(
  (select city_name_ar from public.list_public_locations()
   where zone_id = 'b1100000-0000-0000-0000-000000000001'),
  'مدينة أ',
  'the zone carries its city, so the phone never has to join');

select is(
  (select governorate_name_ar from public.list_public_locations()
   where zone_id = 'b1100000-0000-0000-0000-000000000001'),
  'محافظة أ',
  'the zone carries its governorate');

select is(
  (select delivery_fee_piastres from public.list_public_locations()
   where zone_id = 'b1100000-0000-0000-0000-000000000001'),
  1500::bigint,
  'the zone delivery fee is part of the row');

select is(
  (select city_timezone from public.list_public_locations()
   where zone_id = 'b1100000-0000-0000-0000-000000000001'),
  'Africa/Cairo',
  'the city time zone travels with the row for display only');

select is(
  (select count(*)
   from public.list_public_locations() l
   join public.coverage_zones z on z.id = l.zone_id
   where z.city_id <> l.city_id),
  0::bigint,
  'no row ever pairs a zone with a different city');

select throws_ok(
  $q$ select count(*) from public.governorates $q$,
  '42501', null,
  'anonymous customers cannot read the governorates table directly');

reset role;

-- ── An inactive zone disappears from the picker ────────────────────────────
update public.coverage_zones set is_active = false
where id = 'b2200000-0000-0000-0000-000000000002';

select is(
  (select count(*) from public.list_public_locations()
   where governorate_code = 'rls-gov-b'),
  0::bigint,
  'a city whose only zone is inactive is not offered at all');

-- ── An inactive city disappears even with an active zone ───────────────────
update public.cities set is_active = false
where id = 'b1000000-0000-0000-0000-00000000000a';
update public.coverage_zones set is_active = true
where id = 'b2200000-0000-0000-0000-000000000002';

select is(
  (select count(*) from public.list_public_locations()
   where governorate_code = 'rls-gov-a'),
  0::bigint,
  'an inactive city is not offered');

-- ── An inactive governorate disappears with its cities ─────────────────────
update public.cities set is_active = true
where id = 'b1000000-0000-0000-0000-00000000000a';
update public.governorates set is_active = false
where id = '90000000-0000-0000-0000-000000000002';

select is(
  (select count(*) from public.list_public_locations()
   where governorate_code = 'rls-gov-b'),
  0::bigint,
  'an inactive governorate is not offered');

select is(
  (select count(*) from public.list_public_locations()
   where governorate_code = 'rls-gov-a'),
  1::bigint,
  'the other governorate is untouched');

-- ── The restaurant list still refuses a zone that is not the city's ────────
set local role anon;

select throws_ok(
  $q$ select * from public.list_city_restaurants(
        'b1000000-0000-0000-0000-00000000000a',
        'b2200000-0000-0000-0000-000000000002') $q$,
  '22023', 'ZONE_INVALID',
  'a zone from another city is rejected even though it is active');

reset role;

update public.coverage_zones set is_active = false
where id = 'b1100000-0000-0000-0000-000000000001';

set local role anon;

select throws_ok(
  $q$ select * from public.list_city_restaurants(
        'b1000000-0000-0000-0000-00000000000a',
        'b1100000-0000-0000-0000-000000000001') $q$,
  '22023', 'ZONE_INVALID',
  'a deactivated zone is rejected by the restaurant list');

reset role;

-- ── Grants ─────────────────────────────────────────────────────────────────
select is((
  select count(*) from information_schema.role_routine_grants
  where routine_schema = 'public'
    and routine_name = 'list_public_locations'
    and grantee = 'anon'
    and privilege_type = 'EXECUTE'
), 1::bigint, 'anon may execute list_public_locations');

select is((
  select count(*) from information_schema.role_table_grants
  where table_schema = 'public'
    and table_name = 'governorates'
    and grantee in ('anon', 'authenticated')
    and privilege_type <> 'SELECT'
), 0::bigint, 'nobody holds a write grant on governorates');

select is((
  select count(*) from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'governorates' and c.relrowsecurity
), 1::bigint, 'governorates has RLS enabled');

select * from finish();
rollback;
