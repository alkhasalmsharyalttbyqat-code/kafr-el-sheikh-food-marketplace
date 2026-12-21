-- P4: Arabic catalog search (trigram + full text) with keyset pagination.
begin;
\ir fixtures_rls.psql
select plan(14);

insert into public.menu_categories (id, restaurant_id, name_ar, is_active)
values ('ad000000-0000-0000-0000-000000000001',
        'f1000000-0000-0000-0000-000000000001', 'فئة مخفية', false);

insert into public.menu_items (id, restaurant_id, category_id, name_ar, price_piastres, is_available)
values ('af000000-0000-0000-0000-000000000001',
        'f1000000-0000-0000-0000-000000000001',
        'aa000000-0000-0000-0000-000000000001', 'طبق مخفي', 2000, false);

insert into public.menu_items (id, restaurant_id, category_id, name_ar, price_piastres, is_active)
values ('af000000-0000-0000-0000-000000000002',
        'f1000000-0000-0000-0000-000000000001',
        'ad000000-0000-0000-0000-000000000001', 'طبق فئة مخفية', 1000, false);

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select is(
  (select count(*)::int from public.search_catalog('مطعم أ')
    where id = 'f1000000-0000-0000-0000-000000000001'),
  1, 'a restaurant is found by its Arabic name');

select is(
  (select count(*)::int from public.search_catalog('طبق أ')
    where id = 'ab000000-0000-0000-0000-000000000001'),
  1, 'a dish is found by its Arabic name');

select is(
  (select restaurant_slug from public.search_catalog('طبق أ')
    where id = 'ab000000-0000-0000-0000-000000000001'),
  'rls-restaurant-a', 'a dish carries the public slug of its restaurant');

select is(
  (select count(*)::int from public.search_catalog('مطعم مسودة')
    where id = 'f3000000-0000-0000-0000-000000000003'),
  0, 'draft restaurants stay out of search');

select is(
  (select count(*)::int from public.search_catalog('طبق مخفي')
    where id = 'af000000-0000-0000-0000-000000000001'),
  0, 'unavailable dishes stay out of search');

select is(
  (select count(*)::int from public.search_catalog('طبق فئة مخفية')
    where id = 'af000000-0000-0000-0000-000000000002'),
  0, 'dishes of inactive categories stay out of search');

select is(
  (select count(*)::int from public.search_catalog('مطعم ب', 'b1000000-0000-0000-0000-00000000000a')
    where id = 'f2000000-0000-0000-0000-000000000002'),
  0, 'the city filter excludes other cities');

select is(
  (select count(*)::int from public.search_catalog('مطعم ب', 'b2000000-0000-0000-0000-00000000000b')
    where id = 'f2000000-0000-0000-0000-000000000002'),
  1, 'the city filter keeps the matching city');

select is(
  (select count(*)::int from public.search_catalog('م')),
  0, 'queries shorter than two characters return nothing');

select is(
  (select count(*)::int from public.search_catalog('طبق', null, 1)),
  1, 'the page size is honoured');

select is(
  (select count(*)::int from public.search_catalog('طبق', null, 0)),
  1, 'the page size is clamped to at least one');

select is(
  (select count(*)::int from public.search_catalog('طبق', null, 500)),
  2, 'the page size is clamped to the maximum');

select id as first_id, next_cursor as first_cursor
from public.search_catalog('طبق', null, 1)
limit 1
\gset

select isnt(
  (select id from public.search_catalog('طبق', null, 1, :'first_cursor')),
  :'first_id'::uuid,
  'the cursor moves to the next page');

select throws_ok($q$
  select * from public.search_catalog('طبق', null, 1, 'not-a-cursor')
$q$, '22023', null, 'a malformed cursor is rejected');

select * from finish();
rollback;
