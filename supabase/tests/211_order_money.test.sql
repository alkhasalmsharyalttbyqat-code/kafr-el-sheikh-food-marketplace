-- P5: prices, discounts and totals are decided on the server and cannot be forged.
begin;
\ir fixtures_rls.psql
select plan(24);

insert into public.restaurant_delivery_zones
  (restaurant_id, zone_id, delivery_fee_piastres, min_order_piastres, eta_minutes)
values ('f1000000-0000-0000-0000-000000000001',
        'b1100000-0000-0000-0000-000000000001', 1500, 0, 40);

-- A dish without option groups keeps the payloads in this file small.
insert into public.menu_items (id, category_id, restaurant_id, name_ar, price_piastres)
values ('ab000000-0000-0000-0000-0000000000f5', 'aa000000-0000-0000-0000-000000000001',
        'f1000000-0000-0000-0000-000000000001', 'وجبة كاملة', 10000);

-- A second shop in the same city, so a coupon can be bound to "another" restaurant.
insert into public.restaurants (id, city_id, name_ar, slug, status, is_accepting_orders)
values ('f1000000-0000-0000-0000-0000000000f7', 'b1000000-0000-0000-0000-00000000000a',
        'مطعم آخر', 'other-shop', 'active', true);

insert into public.coupons (id, city_id, restaurant_id, code, type, value,
                            min_order_piastres, max_discount_piastres, ends_at, is_active,
                            usage_limit_total, usage_limit_per_user)
values
  ('cc000000-0000-0000-0000-0000000000c1', 'b1000000-0000-0000-0000-00000000000a',
   'f1000000-0000-0000-0000-000000000001', 'CAP50', 'percent', 50, 0, 1000, null, true, null, null),
  ('cc000000-0000-0000-0000-0000000000c2', 'b1000000-0000-0000-0000-00000000000a',
   null, 'FIXEDBIG', 'fixed', 999999, 0, null, null, true, null, null),
  ('cc000000-0000-0000-0000-0000000000c3', 'b2000000-0000-0000-0000-00000000000b',
   null, 'CITYB', 'fixed', 500, 0, null, null, true, null, null),
  ('cc000000-0000-0000-0000-0000000000c4', 'b1000000-0000-0000-0000-00000000000a',
   'f1000000-0000-0000-0000-0000000000f7', 'OTHER', 'fixed', 500, 0, null, null, true, null, null),
  ('cc000000-0000-0000-0000-0000000000c6', 'b1000000-0000-0000-0000-00000000000a',
   null, 'INACTIVE', 'fixed', 500, 0, null, null, false, null, null),
  ('cc000000-0000-0000-0000-0000000000c7', 'b1000000-0000-0000-0000-00000000000a',
   null, 'MINORDER', 'fixed', 500, 50000, null, null, true, null, null),
  ('cc000000-0000-0000-0000-0000000000c8', 'b1000000-0000-0000-0000-00000000000a',
   null, 'ONCE', 'fixed', 500, 0, null, null, true, null, 1),
  ('cc000000-0000-0000-0000-0000000000c9', 'b1000000-0000-0000-0000-00000000000a',
   null, 'ONLYONE', 'fixed', 500, 0, null, null, true, 1, null);

insert into public.coupons (id, city_id, code, type, value, starts_at, ends_at)
values ('cc000000-0000-0000-0000-0000000000c5', 'b1000000-0000-0000-0000-00000000000a',
        'EXPIRED', 'fixed', 500, now() - interval '2 days', now() - interval '1 day');

insert into public.settings (key, city_id, value)
values ('orders.rate_limit_per_minute', 'b1000000-0000-0000-0000-00000000000a', '100'::jsonb);

create function pg_temp.payload(
  p_coupon text default null,
  p_qty integer default 1,
  p_extra jsonb default '{}'::jsonb,
  p_restaurant uuid default 'f1000000-0000-0000-0000-000000000001',
  p_address uuid default 'ad000000-0000-0000-0000-000000000001'
) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'restaurant_id', p_restaurant,
    'zone_id', 'b1100000-0000-0000-0000-000000000001',
    'address_id', p_address,
    'coupon_code', p_coupon,
    'items', jsonb_build_array(
      jsonb_build_object('menu_item_id', 'ab000000-0000-0000-0000-0000000000f5',
                         'quantity', p_qty, 'option_choice_ids', '[]'::jsonb))
  ) || p_extra;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

-- ── The client cannot move the money ────────────────────────────────────────
select public.place_order(
  pg_temp.payload(null, 1,
    '{"subtotal_piastres": 1, "delivery_fee_piastres": 0, "discount_piastres": 0,
      "total_piastres": 1}'::jsonb),
  'idem-211-0001') as tampered
\gset

select is((:'tampered'::jsonb ->> 'subtotal_piastres')::bigint, 10000::bigint,
  'a forged subtotal in the payload is ignored');
select is((:'tampered'::jsonb ->> 'delivery_fee_piastres')::bigint, 1500::bigint,
  'a forged delivery fee in the payload is ignored');
select is((:'tampered'::jsonb ->> 'total_piastres')::bigint, 11500::bigint,
  'a forged total in the payload is ignored');

-- ── Coupon arithmetic ───────────────────────────────────────────────────────
select is(
  (public.place_order(pg_temp.payload('CAP50'), 'idem-211-0002') ->> 'discount_piastres')::bigint,
  1000::bigint, 'a percentage coupon respects its maximum discount');
select is(
  (public.place_order(pg_temp.payload('CAP50'), 'idem-211-0003') ->> 'total_piastres')::bigint,
  10500::bigint, 'the capped discount is applied to the total');

select is(
  (public.place_order(pg_temp.payload('FIXEDBIG'), 'idem-211-0004') ->> 'discount_piastres')::bigint,
  10000::bigint, 'a fixed coupon never discounts more than the subtotal');
select is(
  (public.place_order(pg_temp.payload('FIXEDBIG'), 'idem-211-0005') ->> 'total_piastres')::bigint,
  1500::bigint, 'the total stays at the delivery fee and never goes negative');

-- ── Coupon scope ────────────────────────────────────────────────────────────
select throws_ok(
  $q$ select public.place_order(pg_temp.payload('CITYB'), 'idem-211-0006') $q$,
  '22023', 'COUPON_INVALID', 'a coupon from another city is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('OTHER'), 'idem-211-0007') $q$,
  '22023', 'COUPON_INVALID', 'a coupon bound to another restaurant is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('EXPIRED'), 'idem-211-0008') $q$,
  '22023', 'COUPON_INVALID', 'an expired coupon is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('INACTIVE'), 'idem-211-0009') $q$,
  '22023', 'COUPON_INVALID', 'an inactive coupon is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('MINORDER'), 'idem-211-0010') $q$,
  '23514', 'COUPON_MIN_ORDER', 'a coupon below its minimum order is rejected');

-- ── Coupon usage limits ─────────────────────────────────────────────────────
select ok(
  (public.place_order(pg_temp.payload('ONCE'), 'idem-211-0011') ->> 'status') = 'pending',
  'the first use of a per-user coupon succeeds');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('ONCE'), 'idem-211-0012') $q$,
  '23514', 'COUPON_USED', 'a per-user limit of one is enforced');

-- Cancelling releases the quota.
select public.cancel_order(
  (select id from public.orders where idempotency_key = 'idem-211-0011'), 'غيّرت رأيي');

select ok(
  (public.place_order(pg_temp.payload('ONCE'), 'idem-211-0013') ->> 'status') = 'pending',
  'cancelling an order frees the per-user coupon quota');

select ok(
  (public.place_order(pg_temp.payload('ONLYONE'), 'idem-211-0014') ->> 'status') = 'pending',
  'the first global use of a limited coupon succeeds');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('ONLYONE', 1, '{}'::jsonb,
       'f1000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000002'),
       'idem-211-0015') $q$,
  '23514', 'COUPON_EXHAUSTED', 'a global usage limit is enforced across customers');

-- ── validate_coupon never consumes ──────────────────────────────────────────
select is(
  (public.validate_coupon('cap50', 10000, 'f1000000-0000-0000-0000-000000000001')
    ->> 'discount_piastres')::bigint,
  1000::bigint, 'validate_coupon returns the same discount the order will apply');

select is(
  public.validate_coupon('CAP50', 10000, 'f1000000-0000-0000-0000-000000000001')
    ->> 'valid',
  'true', 'validate_coupon reports a valid code');

select is(
  public.validate_coupon('NOPE', 10000, 'f1000000-0000-0000-0000-000000000001')
    ->> 'reason',
  'COUPON_INVALID', 'validate_coupon reports an unknown code');

select is(
  public.validate_coupon('MINORDER', 10000, 'f1000000-0000-0000-0000-000000000001')
    ->> 'reason',
  'COUPON_MIN_ORDER', 'validate_coupon reports the minimum order');

select is(
  public.validate_coupon('ONLYONE', 10000, 'f1000000-0000-0000-0000-000000000001')
    ->> 'reason',
  'COUPON_EXHAUSTED', 'validate_coupon reports an exhausted coupon');

reset role;
set local request.jwt.claims = '';

select is(
  (select count(*)::int from public.coupon_redemptions
    where coupon_id = 'cc000000-0000-0000-0000-0000000000c9'), 1,
  'validation alone never writes a redemption row');

set local role anon;
set local request.jwt.claims = '';
select throws_ok(
  $q$ select public.validate_coupon('CAP50', 10000, 'f1000000-0000-0000-0000-000000000001') $q$,
  '42501', null, 'anonymous callers cannot validate coupons');
reset role;

select * from finish();
rollback;
