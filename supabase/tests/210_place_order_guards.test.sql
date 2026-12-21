-- P5: every way to place a bad order is rejected before anything is written.
begin;
\ir fixtures_rls.psql
select plan(21);

insert into public.restaurant_delivery_zones
  (restaurant_id, zone_id, delivery_fee_piastres, min_order_piastres, eta_minutes)
values ('f1000000-0000-0000-0000-000000000001',
        'b1100000-0000-0000-0000-000000000001', 1500, 5000, 40);

insert into public.option_groups (id, menu_item_id, name_ar, min_select, max_select, is_required)
values ('ac000000-0000-0000-0000-0000000000f1',
        'ab000000-0000-0000-0000-000000000001', 'الحجم', 1, 1, true);

insert into public.option_choices (id, group_id, name_ar, price_delta_piastres)
values ('ac000000-0000-0000-0000-0000000000f2',
        'ac000000-0000-0000-0000-0000000000f1', 'كبير', 500);

-- A second dish with its own option group, used to prove cross-item options fail.
insert into public.menu_items (id, category_id, restaurant_id, name_ar, price_piastres)
values ('ab000000-0000-0000-0000-0000000000f3', 'aa000000-0000-0000-0000-000000000001',
        'f1000000-0000-0000-0000-000000000001', 'طبق ج', 2000);
insert into public.option_groups (id, menu_item_id, name_ar, min_select, max_select, is_required)
values ('ac000000-0000-0000-0000-0000000000f3',
        'ab000000-0000-0000-0000-0000000000f3', 'الإضافات', 0, 2, false);
insert into public.option_choices (id, group_id, name_ar, price_delta_piastres)
values ('ac000000-0000-0000-0000-0000000000f4',
        'ac000000-0000-0000-0000-0000000000f3', 'جبن', 300);

-- A second zone in the same city that restaurant A does not serve.
insert into public.coverage_zones (id, city_id, name_ar)
values ('b1100000-0000-0000-0000-0000000000f9', 'b1000000-0000-0000-0000-00000000000a', 'حي بعيد');
insert into public.addresses (id, user_id, city_id, zone_id, label, address_text)
values ('ad000000-0000-0000-0000-0000000000f9', 'c1000000-0000-0000-0000-000000000001',
        'b1000000-0000-0000-0000-00000000000a', 'b1100000-0000-0000-0000-0000000000f9',
        'بعيد', 'شارع بعيد');

insert into public.settings (key, city_id, value)
values ('orders.rate_limit_per_minute', 'b1000000-0000-0000-0000-00000000000a', '100'::jsonb);

create function pg_temp.line(p_item uuid, p_qty integer default 1, p_opts jsonb default '[]'::jsonb)
returns jsonb language sql immutable as $$
  select jsonb_build_object('menu_item_id', p_item, 'quantity', p_qty, 'option_choice_ids', p_opts);
$$;

create function pg_temp.payload(
  p_items jsonb,
  p_coupon text default null,
  p_restaurant uuid default 'f1000000-0000-0000-0000-000000000001',
  p_zone uuid default 'b1100000-0000-0000-0000-000000000001',
  p_address uuid default 'ad000000-0000-0000-0000-000000000001'
) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'restaurant_id', p_restaurant,
    'zone_id', p_zone,
    'address_id', p_address,
    'coupon_code', p_coupon,
    'items', p_items
  );
$$;

-- ── Anonymous callers cannot reach the RPC at all ───────────────────────────
set local role anon;
set local request.jwt.claims = '';
select throws_ok(
  $q$ select public.place_order('{}'::jsonb, 'idem-anon-0001') $q$,
  '42501', null, 'anonymous callers have no execute grant');
reset role;

-- ── Payload shape ───────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('[]'::jsonb), 'idem-210-0001') $q$,
  '22023', 'CART_EMPTY', 'an empty cart is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('{"x":1}'::jsonb), 'idem-210-0002') $q$,
  '22023', 'CART_EMPTY', 'a non-array cart is rejected');

select throws_ok(
  $q$ select public.place_order(
       pg_temp.payload((select jsonb_agg(pg_temp.line('ab000000-0000-0000-0000-000000000001'))
                          from generate_series(1, 51))),
       'idem-210-0003') $q$,
  '22023', 'CART_TOO_LARGE', 'more than fifty lines is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 0))), 'idem-210-0004') $q$,
  '22023', 'ITEM_INVALID', 'a zero quantity is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 100))), 'idem-210-0005') $q$,
  '22023', 'ITEM_INVALID', 'a quantity above ninety-nine is rejected');

select throws_ok(
  $q$ select public.place_order(
       pg_temp.payload(jsonb_build_array(pg_temp.line('ab000000-0000-0000-0000-000000000001'))),
       'short') $q$,
  '22023', 'IDEMPOTENCY_KEY_INVALID', 'an idempotency key shorter than eight characters is rejected');

-- ── Catalog rules ───────────────────────────────────────────────────────────
select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000002', 1))),
       'idem-210-0006') $q$,
  '23514', 'ITEM_UNAVAILABLE', 'a dish from another restaurant is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 1))),
       'idem-210-0007') $q$,
  '23514', 'OPTION_SELECTION_INVALID', 'a required option group must be satisfied');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 1,
                    '["ac000000-0000-0000-0000-0000000000f4"]'::jsonb))),
       'idem-210-0008') $q$,
  '23514', 'OPTION_SELECTION_INVALID', 'an option that belongs to another dish is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 1,
                    '["ac000000-0000-0000-0000-0000000000f2","ac000000-0000-0000-0000-0000000000f2"]'::jsonb))),
       'idem-210-0009') $q$,
  '23514', 'OPTION_SELECTION_INVALID', 'the same option cannot be selected twice');

reset role;
set local request.jwt.claims = '';
update public.menu_items set is_available = false
where id = 'ab000000-0000-0000-0000-0000000000f3';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-0000000000f3', 3))), 'idem-210-0010') $q$,
  '23514', 'ITEM_UNAVAILABLE', 'an unavailable dish is rejected');

reset role;
set local request.jwt.claims = '';
update public.menu_items set is_available = true
where id = 'ab000000-0000-0000-0000-0000000000f3';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

-- ── Shop, zone and address rules ────────────────────────────────────────────
select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 1,
                    '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb)),
       p_zone => 'b1100000-0000-0000-0000-0000000000f9',
       p_address => 'ad000000-0000-0000-0000-0000000000f9'),
       'idem-210-0011') $q$,
  '23514', 'ZONE_NOT_SERVED', 'a zone the restaurant does not deliver to is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 1,
                    '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb)),
       p_address => 'ad000000-0000-0000-0000-000000000002'),
       'idem-210-0012') $q$,
  '22023', 'ADDRESS_INVALID', 'an address that belongs to another customer is rejected');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 1,
                    '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb)),
       p_zone => 'b1100000-0000-0000-0000-0000000000f9'),
       'idem-210-0013') $q$,
  '23514', 'ADDRESS_ZONE_MISMATCH', 'the zone must match the saved address zone');

reset role;
set local request.jwt.claims = '';
update public.restaurant_delivery_zones set min_order_piastres = 6000
where restaurant_id = 'f1000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 1,
                    '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb))),
       'idem-210-0014') $q$,
  '23514', 'MIN_ORDER_NOT_MET', 'the zone minimum order is enforced');

reset role;
set local request.jwt.claims = '';
update public.restaurant_delivery_zones set min_order_piastres = 5000
where restaurant_id = 'f1000000-0000-0000-0000-000000000001';
update public.restaurants set is_accepting_orders = false
where id = 'f1000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 1,
                    '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb))),
       'idem-210-0015') $q$,
  '23514', 'RESTAURANT_CLOSED', 'a shop that stopped accepting orders is rejected');

reset role;
set local request.jwt.claims = '';
update public.restaurants set is_accepting_orders = true
where id = 'f1000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok(
  $q$ select public.place_order(
       pg_temp.payload(jsonb_build_array(
         pg_temp.line('ab000000-0000-0000-0000-000000000001', 1,
                      '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb)))
       || '{"fulfillment_type":"pickup"}'::jsonb,
       'idem-210-0016') $q$,
  '22023', 'FULFILLMENT_UNSUPPORTED', 'pickup is deferred to v1.x and rejected');

-- ── Rate limit ──────────────────────────────────────────────────────────────
reset role;
set local request.jwt.claims = '';
update public.orders set created_at = now() - interval '10 minutes'
where customer_id = 'c1000000-0000-0000-0000-000000000001';

update public.settings set value = '2'::jsonb
where key = 'orders.rate_limit_per_minute'
  and city_id = 'b1000000-0000-0000-0000-00000000000a';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select public.place_order(pg_temp.payload(jsonb_build_array(
  pg_temp.line('ab000000-0000-0000-0000-000000000001', 2,
               '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb))), 'idem-210-0017');
select public.place_order(pg_temp.payload(jsonb_build_array(
  pg_temp.line('ab000000-0000-0000-0000-000000000001', 2,
               '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb))), 'idem-210-0018');

select throws_ok(
  $q$ select public.place_order(pg_temp.payload(jsonb_build_array(
       pg_temp.line('ab000000-0000-0000-0000-000000000001', 2,
                    '["ac000000-0000-0000-0000-0000000000f2"]'::jsonb))),
       'idem-210-0019') $q$,
  '53400', 'RATE_LIMITED', 'a customer cannot exceed the per-minute order limit');

-- ── Nothing leaked from the failed attempts ─────────────────────────────────
reset role;
set local request.jwt.claims = '';

select is((select count(*)::int from public.orders
            where customer_id = 'c1000000-0000-0000-0000-000000000001'), 3,
  'only the two rate-limit orders were written; every rejected attempt left no row');

select is((select count(*)::int from public.orders
            where idempotency_key like 'idem-210-%'), 2,
  'rejected attempts did not consume an idempotency key');

select * from finish();
rollback;
