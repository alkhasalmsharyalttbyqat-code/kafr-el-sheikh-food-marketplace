-- The seed must deliver a usable launch configuration.
begin;
select plan(4);

select is(
  (select count(*) from public.cities where code = 'kafr-el-sheikh' and name_ar = 'كفر الشيخ'),
  1::bigint, 'Kafr El-Sheikh is seeded as the launch city');

select cmp_ok(
  (select count(*) from public.coverage_zones z
     join public.cities c on c.id = z.city_id
    where c.code = 'kafr-el-sheikh'),
  '>=', 6::bigint, 'coverage zones are seeded');

select is(
  (select value from public.settings where key = 'payments.cod_enabled' and city_id is null),
  'true'::jsonb, 'cash on delivery is enabled by default');

select is(
  (select count(*) from public.settings where city_id is null),
  13::bigint, 'platform settings are seeded, including the P7 feature flags');

select * from finish();
rollback;
