-- P5: a delivery order is priced, snapshotted and recorded entirely on the server.
begin;
\ir fixtures_rls.psql
select plan(19);

-- Restaurant A serves zone A, and its dish has one required option group.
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

insert into public.settings (key, city_id, value)
values ('orders.rate_limit_per_minute', 'b1000000-0000-0000-0000-00000000000a', '100'::jsonb);

create function pg_temp.test_order_id() returns uuid
language sql stable as $$
  select id from public.orders where idempotency_key = 'idem-209-0001';
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select public.place_order(
  jsonb_build_object(
    'restaurant_id', 'f1000000-0000-0000-0000-000000000001',
    'zone_id', 'b1100000-0000-0000-0000-000000000001',
    'address_id', 'ad000000-0000-0000-0000-000000000001',
    'coupon_code', 'RLS10',
    'customer_note', 'بدون بصل',
    'subtotal_piastres', 1,
    'discount_piastres', 99999,
    'total_piastres', 1,
    'items', jsonb_build_array(
      jsonb_build_object('menu_item_id', 'ab000000-0000-0000-0000-000000000001',
                         'quantity', 2,
                         'option_choice_ids', jsonb_build_array('ac000000-0000-0000-0000-0000000000f2')),
      jsonb_build_object('menu_item_id', 'ab000000-0000-0000-0000-000000000001',
                         'quantity', 1,
                         'option_choice_ids', jsonb_build_array('ac000000-0000-0000-0000-0000000000f2'))
    )
  ),
  'idem-209-0001'
) as placed
\gset

select is((:'placed'::jsonb ->> 'status'), 'pending', 'a new order starts as pending');
select is((:'placed'::jsonb ->> 'payment_method'), 'cash', 'payment is cash on delivery');
select is((:'placed'::jsonb ->> 'subtotal_piastres')::bigint, 15000::bigint,
  'the subtotal is recomputed from menu prices and ignores the client value');
select is((:'placed'::jsonb ->> 'delivery_fee_piastres')::bigint, 1500::bigint,
  'the delivery fee comes from the restaurant zone');
select is((:'placed'::jsonb ->> 'discount_piastres')::bigint, 1500::bigint,
  'the percent coupon is applied on the server');
select is((:'placed'::jsonb ->> 'total_piastres')::bigint, 15000::bigint,
  'the total is subtotal + fee - discount, never the client value');
select matches((:'placed'::jsonb ->> 'order_number'), '^KFS-[0-9]{6,}$',
  'the order number follows the KFS-000000 format');

reset role;
set local request.jwt.claims = '';

select is((select count(*)::int from public.order_items
            where order_id = pg_temp.test_order_id()), 2,
  'one row per cart line is stored');
select is((select sum(line_total_piastres)::bigint from public.order_items
            where order_id = pg_temp.test_order_id()), 15000::bigint,
  'the stored lines add up to the subtotal');
select is((select count(*)::int from public.order_item_options oio
            join public.order_items oi on oi.id = oio.order_item_id
           where oi.order_id = pg_temp.test_order_id()), 2,
  'every selected option is snapshotted');
select is((select name_snapshot from public.order_items
            where order_id = pg_temp.test_order_id() limit 1),
  'طبق أ', 'the dish name is snapshotted at order time');
select is((select unit_price_piastres from public.order_items
            where order_id = pg_temp.test_order_id() limit 1),
  4500::bigint, 'the unit price is snapshotted at order time');
select is((select options_delta_piastres from public.order_items
            where order_id = pg_temp.test_order_id() and quantity = 2 limit 1),
  1000::bigint, 'the option delta is stored per line, not per unit');
select is((select count(*)::int from public.order_status_history
            where order_id = pg_temp.test_order_id()), 1,
  'the creation is recorded in the status trail');
select is((select count(*)::int from public.coupon_redemptions
            where order_id = pg_temp.test_order_id()), 1,
  'the coupon is consumed exactly once');
select is((select count(*)::int from public.outbox_events
            where type = 'order.created'
              and payload ->> 'order_id' = pg_temp.test_order_id()::text), 1,
  'an outbox event is queued for notifications');
select is((select count(*)::int from public.audit_log
            where action = 'order.place' and entity_id = pg_temp.test_order_id()), 1,
  'placing an order is audited');
select is((select address_snapshot ->> 'text' from public.orders
            where id = pg_temp.test_order_id()), 'شارع أ',
  'the delivery address is snapshotted as text');
select ok(
  not (select address_snapshot ? 'lat' from public.orders where id = pg_temp.test_order_id()),
  'no coordinates are stored in the address snapshot');

select * from finish();
rollback;
