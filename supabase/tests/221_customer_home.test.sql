-- P8: the customer home feed. list_city_restaurants is the only read path the
-- home screen uses, and app.restaurant_open_at is the single place where
-- "open now" is decided.
begin;
\ir fixtures_rls.psql
select plan(34);

-- City A gets two more approved restaurants so paging has something to page.
insert into public.restaurants (id, city_id, name_ar, slug, status, is_accepting_orders) values
  ('f4000000-0000-0000-0000-000000000004', 'b1000000-0000-0000-0000-00000000000a',
   'مطعم ج', 'rls-restaurant-c', 'active', true),
  ('f5000000-0000-0000-0000-000000000005', 'b1000000-0000-0000-0000-00000000000a',
   'مطعم د', 'rls-restaurant-d', 'active', false);

-- Friday runs past midnight, Saturday is closed, the rest are ordinary days.
insert into public.restaurant_hours (restaurant_id, day_of_week, open_time, close_time, is_closed)
select 'f1000000-0000-0000-0000-000000000001', d,
       case when d = 5 then '18:00'::time else '09:00'::time end,
       case when d = 5 then '02:00'::time else '23:00'::time end,
       d = 6
from generate_series(0, 6) as d;

insert into public.restaurant_delivery_zones (
  restaurant_id, zone_id, delivery_fee_piastres, min_order_piastres, eta_minutes
) values
  ('f1000000-0000-0000-0000-000000000001', 'b1100000-0000-0000-0000-000000000001', 1500, 5000, 30),
  ('f4000000-0000-0000-0000-000000000004', 'b1100000-0000-0000-0000-000000000001', 2000, 7500, 45);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-01-02 21:30:00+00'),
  true, 'Friday 23:30 Cairo is inside an 18:00→02:00 window');

select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-01-02 23:30:00+00'),
  true, 'Saturday 01:30 still belongs to Friday''s overnight window');

select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-01-03 01:00:00+00'),
  false, 'Saturday 03:00 is after the overnight window closed');

select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-01-03 08:00:00+00'),
  false, 'Saturday is a closed day even inside the usual hours');

select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-01-04 08:00:00+00'),
  true, 'Sunday 10:00 is inside 09:00→23:00');

-- Egypt runs on UTC+2 in winter and UTC+3 under DST (last Friday of April to
-- the last Thursday of October). The same instant must not be judged the same
-- way in both seasons.
select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-07-05 06:30:00+00'),
  true, 'July: 06:30 UTC is 09:30 Cairo, already inside 09:00→23:00');

select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-07-05 20:30:00+00'),
  false, 'July: 20:30 UTC is 23:30 Cairo, past closing time');

select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-01-04 06:30:00+00'),
  false, 'January: 06:30 UTC is 08:30 Cairo, still before opening');

select is(
  app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', '2026-01-04 21:30:00+00'),
  false, 'Sunday 23:30 is after closing time');

select is(
  app.restaurant_open_at('f4000000-0000-0000-0000-000000000004', '2026-01-04 08:00:00+00'),
  null, 'a restaurant with no schedule has no computed answer');

select is(
  app.restaurant_open_at('f3000000-0000-0000-0000-000000000003', '2026-01-04 08:00:00+00'),
  null, 'a draft restaurant has no public schedule');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select is(
  (select count(*)::int from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a')),
  3, 'anonymous visitors see the three approved restaurants of the city');

select is(
  (select count(*)::int from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a')
    where name_ar = 'مطعم مسودة'),
  0, 'draft restaurants are never listed');

select is(
  (select count(*)::int from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a')
    where name_ar = 'مطعم ب'),
  0, 'restaurants of another city are never listed');

select ok(
  position('phone' in pg_get_function_result('public.list_city_restaurants(uuid, uuid, integer, text)'::regprocedure)) = 0
  and position('address' in pg_get_function_result('public.list_city_restaurants(uuid, uuid, integer, text)'::regprocedure)) = 0
  and position('status' in pg_get_function_result('public.list_city_restaurants(uuid, uuid, integer, text)'::regprocedure)) = 0,
  'the public payload carries no phone, address or status column');

select is(
  (select array_agg(name_ar order by name_ar)
     from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a')),
  array['مطعم أ', 'مطعم ج', 'مطعم د'],
  'the list is ordered by name so the keyset cursor is stable');

select is(
  (select count(*)::int from public.list_city_restaurants(
     'b1000000-0000-0000-0000-00000000000a', 'b1100000-0000-0000-0000-000000000001')),
  2, 'the zone filter keeps only restaurants that deliver to that zone');

select is(
  (select delivery_fee_piastres from public.list_city_restaurants(
     'b1000000-0000-0000-0000-00000000000a', 'b1100000-0000-0000-0000-000000000001')
   where name_ar = 'مطعم أ'),
  1500::bigint, 'the zone fee comes back with the row');

select is(
  (select zone_min_order_piastres from public.list_city_restaurants(
     'b1000000-0000-0000-0000-00000000000a', 'b1100000-0000-0000-0000-000000000001')
   where name_ar = 'مطعم أ'),
  5000::bigint, 'the zone minimum order comes back with the row');

select is(
  (select eta_minutes from public.list_city_restaurants(
     'b1000000-0000-0000-0000-00000000000a', 'b1100000-0000-0000-0000-000000000001')
   where name_ar = 'مطعم أ'),
  30::smallint, 'the zone ETA comes back with the row');

select is(
  (select count(*)::int from public.list_city_restaurants(
     'b1000000-0000-0000-0000-00000000000a', 'b1100000-0000-0000-0000-000000000001')
   where name_ar = 'مطعم د'),
  0, 'a restaurant that does not serve the zone is filtered out');

select is(
  (select array_agg(name_ar order by name_ar)
     from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a', null, 2)),
  array['مطعم أ', 'مطعم ج'],
  'the first page respects the limit');

create temporary table home_page_one as
  select * from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a', null, 2);

select is(
  (select array_agg(name_ar order by name_ar)
     from public.list_city_restaurants(
       'b1000000-0000-0000-0000-00000000000a', null, 2,
       (select next_cursor from home_page_one order by name_ar desc limit 1))),
  array['مطعم د'],
  'the second page starts after the last row of the first page');

select is(
  (select count(distinct id)::int from (
     select id from home_page_one
     union all
     select id from public.list_city_restaurants(
       'b1000000-0000-0000-0000-00000000000a', null, 2,
       (select next_cursor from home_page_one order by name_ar desc limit 1))
   ) as paged),
  3, 'paging never repeats or skips a restaurant');

select is(
  (select next_cursor from home_page_one order by name_ar desc limit 1) is not null,
  true, 'the last row of a page carries a cursor while another page follows');

select is(
  (select next_cursor from public.list_city_restaurants(
     'b1000000-0000-0000-0000-00000000000a', null, 2,
     (select next_cursor from home_page_one order by name_ar desc limit 1))),
  null, 'the last page carries no cursor, so the client stops without asking again');

select is(
  (select count(*)::int from public.list_city_restaurants(
     'b1000000-0000-0000-0000-00000000000a', null, 0)),
  1, 'a limit below one is clamped to a single row');

select throws_ok(
  $q$ select * from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a', null, 5, 'not-a-cursor') $q$,
  '22023', 'CURSOR_INVALID', 'a tampered cursor is rejected');

select throws_ok(
  $q$ select * from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a',
        'b2200000-0000-0000-0000-000000000002') $q$,
  '22023', 'ZONE_INVALID', 'a zone from another city is rejected');

select throws_ok(
  $q$ select * from public.list_city_restaurants(null) $q$,
  '22023', 'CITY_REQUIRED', 'the city is mandatory');

select throws_ok(
  $q$ select app.restaurant_open_at('f1000000-0000-0000-0000-000000000001', now()) $q$,
  '42501', null, 'anonymous visitors cannot call the open-now helper directly');

select is(
  (select is_accepting_orders from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a')
    where name_ar = 'مطعم د'),
  false, 'a paused restaurant stays listed but reports that it is not accepting');

select is(
  (select is_open_now from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a')
    where name_ar = 'مطعم ج'),
  true, 'a restaurant with no schedule counts as open');

select is(
  (select has_schedule from public.list_city_restaurants('b1000000-0000-0000-0000-00000000000a')
    where name_ar = 'مطعم ج'),
  false, 'the payload states that no schedule is configured');

select * from finish();
rollback;
