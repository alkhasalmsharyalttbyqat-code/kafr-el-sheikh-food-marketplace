-- Money integrity: the constraints that make a wrong total impossible.
begin;
\ir fixtures.psql
select plan(9);

select lives_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres, address_snapshot)
  values ('99999999-0000-0000-0000-0000000000c1',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000000a',
    10000, 1500, 0, 11500, '{}'::jsonb)
$q$, 'a consistent order is accepted');

select throws_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres, address_snapshot)
  values ('99999999-0000-0000-0000-0000000000c2',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000000a',
    10000, 1500, 0, 99999, '{}'::jsonb)
$q$, '23514', null, 'total must equal subtotal + fee - discount');

select throws_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres, address_snapshot)
  values ('99999999-0000-0000-0000-0000000000c3',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000000a',
    10000, 1500, 12000, 0, '{}'::jsonb)
$q$, '23514', null, 'discount cannot exceed subtotal');

select throws_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    fulfillment_type, subtotal_piastres, delivery_fee_piastres, discount_piastres,
    total_piastres, address_snapshot)
  values ('99999999-0000-0000-0000-0000000000c4',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000000a',
    'pickup', 10000, 1500, 0, 11500, '{}'::jsonb)
$q$, '23514', null, 'pickup orders carry no delivery fee');

select throws_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres, address_snapshot)
  values ('99999999-0000-0000-0000-0000000000c5',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000000a',
    10000, 1500, 0, -1, '{}'::jsonb)
$q$, '23514', null, 'negative totals are rejected');

select throws_ok($q$
  insert into public.order_items (order_id, name_snapshot, unit_price_piastres, quantity,
    options_delta_piastres, line_total_piastres)
  values ('99999999-0000-0000-0000-00000000000a', 'كشري', 1000, 2, 0, 9999)
$q$, '23514', null, 'line total must match unit price x quantity + options');

select throws_ok($q$
  insert into public.order_items (order_id, name_snapshot, unit_price_piastres, quantity,
    options_delta_piastres, line_total_piastres)
  values ('99999999-0000-0000-0000-00000000000a', 'كشري', 1000, 0, 0, 0)
$q$, '23514', null, 'quantity must be at least 1');

select throws_ok($q$
  update public.orders set total_piastres = 1 where id = '99999999-0000-0000-0000-00000000000a'
$q$, '42501', null, 'order money is immutable after insert');

select throws_ok($q$
  update public.orders set coupon_id = 'ffffffff-0000-0000-0000-00000000000a'
  where id = '99999999-0000-0000-0000-00000000000a'
$q$, '42501', null, 'attaching a coupon after placement is rejected');

select * from finish();
rollback;
