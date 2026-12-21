-- Anonymous browsing is limited to the public catalog.
begin;
\ir fixtures_rls.psql
select plan(9);

set local role anon;

select is((select count(*) from public.restaurants), 2::bigint,
  'anon sees only active restaurants');
select is((select count(*) from public.restaurants
            where id = 'f3000000-0000-0000-0000-000000000003'), 0::bigint,
  'anon cannot see a draft restaurant');
select is((select count(*) from public.menu_items), 2::bigint,
  'anon sees menu items of active restaurants only');
select is((select count(*) from public.cities), 3::bigint,
  'anon sees active cities');
select throws_ok($q$
  insert into public.restaurants (city_id, name_ar, slug)
  values ('b1000000-0000-0000-0000-00000000000a', 'مطعم دخيل', 'intruder')
$q$, '42501', null, 'anon cannot create a restaurant');
select throws_ok($q$ select count(*) from public.orders $q$,
  '42501', null, 'anon has no access to orders');
select throws_ok($q$ select count(*) from public.profiles $q$,
  '42501', null, 'anon has no access to profiles');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.restaurants), 2::bigint,
  'customer sees active restaurants only');
select is((select count(*) from public.promotions), 0::bigint,
  'no promotions are visible when none exist');

reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
