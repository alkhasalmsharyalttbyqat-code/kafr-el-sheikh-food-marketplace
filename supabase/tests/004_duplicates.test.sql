-- Uniqueness and duplicate protection.
begin;
\ir fixtures.psql
select plan(10);

select throws_ok($q$
  insert into public.coupons (city_id, code, type, value)
  values ('aaaaaaaa-0000-0000-0000-00000000000a', 'TEST10', 'percent', 5)
$q$, '23505', null, 'coupon code is unique per city');

select lives_ok($q$
  insert into public.coupons (city_id, code, type, value)
  values ('aaaaaaaa-0000-0000-0000-00000000000b', 'TEST10', 'percent', 5)
$q$, 'the same code is allowed in another city');

select lives_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres,
    address_snapshot, idempotency_key)
  values ('99999999-0000-0000-0000-0000000000e1',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000000a',
    5000, 0, 0, 5000, '{}'::jsonb, 'idem-key-0001')
$q$, 'the first order with an idempotency key is accepted');

select throws_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres,
    address_snapshot, idempotency_key)
  values ('99999999-0000-0000-0000-0000000000e3',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-00000000000a',
    5000, 0, 0, 5000, '{}'::jsonb, 'idem-key-0001')
$q$, '23505', null, 'a repeated idempotency key is rejected for the same customer');

select lives_ok($q$
  insert into public.orders (id, city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres,
    address_snapshot, idempotency_key)
  values ('99999999-0000-0000-0000-0000000000e2',
    'aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000a',
    '33333333-3333-3333-3333-333333333333', 'bbbbbbbb-0000-0000-0000-00000000000a',
    5000, 0, 0, 5000, '{}'::jsonb, 'idem-key-0001')
$q$, 'another customer may reuse the same idempotency key');

select lives_ok($q$
  insert into public.favorites (user_id, restaurant_id)
  values ('11111111-1111-1111-1111-111111111111', 'cccccccc-0000-0000-0000-00000000000a')
$q$, 'first favorite is accepted');

select throws_ok($q$
  insert into public.favorites (user_id, restaurant_id)
  values ('11111111-1111-1111-1111-111111111111', 'cccccccc-0000-0000-0000-00000000000a')
$q$, '23505', null, 'favorites cannot be duplicated');

select lives_ok($q$
  insert into public.addresses (user_id, city_id, zone_id, label, address_text, is_default)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-00000000000a',
    'bbbbbbbb-0000-0000-0000-00000000000a', 'المنزل', 'شارع الجيش', true)
$q$, 'first default address is accepted');

select throws_ok($q$
  insert into public.addresses (user_id, city_id, zone_id, label, address_text, is_default)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-00000000000a',
    'bbbbbbbb-0000-0000-0000-00000000000a', 'العمل', 'شارع آخر', true)
$q$, '23505', null, 'a customer can have only one default address');

select throws_ok($q$
  insert into public.restaurant_members (restaurant_id, user_id, role)
  values ('cccccccc-0000-0000-0000-00000000000a', '22222222-2222-2222-2222-222222222222', 'owner'),
         ('cccccccc-0000-0000-0000-00000000000a', '33333333-3333-3333-3333-333333333333', 'owner')
$q$, '23505', null, 'a restaurant can have only one owner');

select * from finish();
rollback;
