-- City isolation: no entity may mix two cities.
begin;
\ir fixtures.psql
select plan(6);

select lives_ok($q$
  insert into public.addresses (user_id, city_id, zone_id, label, address_text)
  values ('11111111-1111-1111-1111-111111111111',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000a',
    'المنزل', 'شارع الجيش، كفر الشيخ')
$q$, 'address inside one city is accepted');

select throws_ok($q$
  insert into public.addresses (user_id, city_id, zone_id, label, address_text)
  values ('11111111-1111-1111-1111-111111111111',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000b',
    'المنزل', 'عنوان في مدينة أخرى')
$q$, '23514', null, 'address zone must belong to the address city');

select throws_ok($q$
  insert into public.restaurant_delivery_zones (restaurant_id, zone_id, delivery_fee_piastres)
  values ('cccccccc-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000b', 2000)
$q$, '23514', null, 'a restaurant cannot serve a zone from another city');

select throws_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres, address_snapshot)
  values ('99999999-0000-0000-0000-0000000000d1',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000000b',
    5000, 0, 0, 5000, '{}'::jsonb)
$q$, '23514', null, 'order zone must match the order city');

select throws_ok($q$
  insert into public.coupons (city_id, restaurant_id, code, type, value)
  values ('aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000b',
    'CROSS1', 'percent', 10)
$q$, '23514', null, 'coupon city must match its restaurant city');

select throws_ok($q$
  insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres)
  values ('cccccccc-0000-0000-0000-00000000000a', 'dddddddd-0000-0000-0000-00000000000b',
    'طبق غريب', 1000)
$q$, '23503', null, 'a menu item cannot use another restaurant category');

select * from finish();
rollback;
