-- P4: catalog writes under RLS, menu options, hours and delivery zones.
begin;
\ir fixtures_rls.psql
select plan(18);

set local role authenticated;
set local request.jwt.claims = '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated"}';

select lives_ok($q$
  insert into public.menu_categories (id, restaurant_id, name_ar, sort_order)
  values ('ac000000-0000-0000-0000-000000000001',
          'f1000000-0000-0000-0000-000000000001', 'مشروبات', 2)
$q$, 'a manager can create a category');

select lives_ok($q$
  insert into public.menu_items (id, restaurant_id, category_id, name_ar, price_piastres, image_url)
  values ('ac000000-0000-0000-0000-000000000002',
          'f1000000-0000-0000-0000-000000000001',
          'ac000000-0000-0000-0000-000000000001', 'شاي', 1000,
          'https://cdn.example.test/restaurants/f1000000-0000-0000-0000-000000000001/menu/tea.webp')
$q$, 'a manager can create an item with an https image');

select throws_ok($q$
  insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres, image_url)
  values ('f1000000-0000-0000-0000-000000000001',
          'ac000000-0000-0000-0000-000000000001', 'قهوة', 1000,
          'http://insecure.example.test/coffee.png')
$q$, '23514', null, 'image urls must use https');

select throws_ok($q$
  insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres)
  values ('f1000000-0000-0000-0000-000000000001',
          'ac000000-0000-0000-0000-000000000001', 'سلبي', -1)
$q$, '23514', null, 'negative prices are rejected');

select lives_ok($q$
  insert into public.option_groups (id, menu_item_id, name_ar, min_select, max_select, is_required)
  values ('ac000000-0000-0000-0000-000000000003',
          'ac000000-0000-0000-0000-000000000002', 'الحجم', 1, 1, true)
$q$, 'a manager can add an option group');

select lives_ok($q$
  insert into public.option_choices (group_id, name_ar, price_delta_piastres)
  values ('ac000000-0000-0000-0000-000000000003', 'كبير', 500)
$q$, 'a manager can add an option choice');

select throws_ok($q$
  insert into public.option_groups (menu_item_id, name_ar, min_select, max_select)
  values ('ac000000-0000-0000-0000-000000000002', 'نطاق خاطئ', 3, 1)
$q$, '23514', null, 'an impossible selection range is rejected');

select throws_ok($q$
  insert into public.menu_categories (restaurant_id, name_ar)
  values ('f2000000-0000-0000-0000-000000000002', 'تسلل')
$q$, '42501', null, 'a manager cannot write into another restaurant');

select throws_ok($q$
  insert into public.option_groups (menu_item_id, name_ar, min_select, max_select)
  values ('ab000000-0000-0000-0000-000000000002', 'خيارات مطعم آخر', 0, 1)
$q$, '42501', null, 'a manager cannot attach options to another restaurant item');

set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

select throws_ok($q$
  insert into public.menu_categories (restaurant_id, name_ar)
  values ('f1000000-0000-0000-0000-000000000001', 'من الموظف')
$q$, '42501', null, 'staff cannot change the menu');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok($q$
  insert into public.menu_categories (restaurant_id, name_ar)
  values ('f1000000-0000-0000-0000-000000000001', 'من الزائر')
$q$, '42501', null, 'anonymous visitors cannot change the menu');

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok($q$
  insert into public.restaurant_hours (restaurant_id, day_of_week, open_time, close_time)
  values ('f1000000-0000-0000-0000-000000000001', 0, '09:00', '23:30')
$q$, 'the owner can set opening hours');

select throws_ok($q$
  insert into public.restaurant_hours (restaurant_id, day_of_week, open_time, close_time)
  values ('f1000000-0000-0000-0000-000000000001', 0, '10:00', '22:00')
$q$, '23505', null, 'only one row per weekday');

select throws_ok($q$
  insert into public.restaurant_hours (restaurant_id, day_of_week)
  values ('f1000000-0000-0000-0000-000000000001', 1)
$q$, '23514', null, 'an open day needs both times');

select lives_ok($q$
  insert into public.restaurant_delivery_zones (restaurant_id, zone_id, delivery_fee_piastres, eta_minutes)
  values ('f1000000-0000-0000-0000-000000000001',
          'b1100000-0000-0000-0000-000000000001', 1500, 40)
$q$, 'the owner can serve a zone of the same city');

select throws_ok($q$
  insert into public.restaurant_delivery_zones (restaurant_id, zone_id, delivery_fee_piastres)
  values ('f1000000-0000-0000-0000-000000000001',
          'b2200000-0000-0000-0000-000000000002', 1500)
$q$, '23514', null, 'a zone of another city is rejected');

select lives_ok($q$
  update public.restaurants
     set name_ar = 'مطعم أ الجديد', avg_prep_minutes = 25
   where id = 'f1000000-0000-0000-0000-000000000001'
$q$, 'the owner can edit the restaurant profile');

select throws_ok($q$
  update public.restaurants
     set status = 'suspended'
   where id = 'f1000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'a manager cannot change the approval status');

select * from finish();
rollback;
