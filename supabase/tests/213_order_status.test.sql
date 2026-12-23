-- P5: only the documented transitions exist, and only the right people can take them.
begin;
\ir fixtures_rls.psql
select plan(22);

insert into public.restaurant_delivery_zones
  (restaurant_id, zone_id, delivery_fee_piastres, min_order_piastres, eta_minutes)
values ('f1000000-0000-0000-0000-000000000001',
        'b1100000-0000-0000-0000-000000000001', 1500, 0, 40);

insert into public.menu_items (id, category_id, restaurant_id, name_ar, price_piastres)
values ('ab000000-0000-0000-0000-0000000000f5', 'aa000000-0000-0000-0000-000000000001',
        'f1000000-0000-0000-0000-000000000001', 'وجبة كاملة', 10000);

insert into public.settings (key, city_id, value)
values ('orders.rate_limit_per_minute', 'b1000000-0000-0000-0000-00000000000a', '100'::jsonb);

-- ── The happy path, taken by a staff member ─────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

select is(
  public.update_order_status('ee000000-0000-0000-0000-000000000001', 'confirmed') ->> 'status',
  'confirmed', 'staff can confirm a pending order');
select is(
  public.update_order_status('ee000000-0000-0000-0000-000000000001', 'preparing') ->> 'status',
  'preparing', 'staff can start preparing');
select is(
  public.update_order_status('ee000000-0000-0000-0000-000000000001', 'out_for_delivery') ->> 'status',
  'out_for_delivery', 'staff can hand the order to delivery');
select is(
  public.update_order_status('ee000000-0000-0000-0000-000000000001', 'delivered') ->> 'status',
  'delivered', 'staff can mark the order delivered');

reset role;
set local request.jwt.claims = '';

select isnt((select confirmed_at from public.orders where id = 'ee000000-0000-0000-0000-000000000001'),
  null, 'confirmed_at is stamped on confirmation');
select isnt((select delivered_at from public.orders where id = 'ee000000-0000-0000-0000-000000000001'),
  null, 'delivered_at is stamped on delivery');
select is((select count(*)::int from public.order_status_history
            where order_id = 'ee000000-0000-0000-0000-000000000001'), 5,
  'the trail holds the creation plus four transitions');
select is((select count(*)::int from public.audit_log
            where action = 'order.status' and entity_id = 'ee000000-0000-0000-0000-000000000001'), 4,
  'every transition is audited');
select is((select count(*)::int from public.outbox_events
            where type = 'order.status_changed'
              and payload ->> 'order_id' = 'ee000000-0000-0000-0000-000000000001'), 4,
  'every transition queues a notification event');

-- ── The matrix is enforced even below the RPC ───────────────────────────────
select throws_ok(
  $q$ update public.orders set status = 'delivered'
      where id = 'ee000000-0000-0000-0000-000000000003' $q$,
  '23514', 'ORDER_TRANSITION_NOT_ALLOWED',
  'a jump from pending to delivered is refused by the table guard');

-- ── Only the right people ───────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok(
  $q$ select public.update_order_status('ee000000-0000-0000-0000-000000000001', 'confirmed') $q$,
  '42501', 'FORBIDDEN', 'the owner of another restaurant cannot touch the order');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';
select throws_ok(
  $q$ select public.update_order_status('ee000000-0000-0000-0000-000000000001', 'confirmed') $q$,
  '42501', 'FORBIDDEN', 'an administrator of another city cannot touch the order');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok(
  $q$ select public.update_order_status('ee000000-0000-0000-0000-000000000001', 'confirmed') $q$,
  '42501', 'FORBIDDEN', 'a customer cannot drive the lifecycle');
reset role;
set local request.jwt.claims = '';

-- ── A fresh order for the administrative paths ──────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';

select public.place_order(
  jsonb_build_object(
    'restaurant_id', 'f1000000-0000-0000-0000-000000000001',
    'zone_id', 'b1100000-0000-0000-0000-000000000001',
    'address_id', 'ad000000-0000-0000-0000-000000000002',
    'items', jsonb_build_array(jsonb_build_object(
      'menu_item_id', 'ab000000-0000-0000-0000-0000000000f5',
      'quantity', 1, 'option_choice_ids', '[]'::jsonb))
  ),
  'idem-213-0001'
) as placed
\gset

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is(
  public.update_order_status((:'placed'::jsonb ->> 'order_id')::uuid, 'confirmed') ->> 'status',
  'confirmed', 'the administrator of the order city can confirm it');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(
  $q$ select public.update_order_status((select id from public.orders
                                          where idempotency_key = 'idem-213-0001'), 'confirmed') $q$,
  '23514', 'STATUS_UNCHANGED', 'repeating the current status is refused');
select is(
  public.update_order_status((select id from public.orders
                               where idempotency_key = 'idem-213-0001'), 'preparing') ->> 'status',
  'preparing', 'a manager can move the order to preparing');
select throws_ok(
  $q$ select public.update_order_status((select id from public.orders
                                          where idempotency_key = 'idem-213-0001'),
                                        'rejected', 'نفدت المكونات') $q$,
  '23514', 'ORDER_TRANSITION_NOT_ALLOWED', 'a confirmed order cannot be rejected');
select throws_ok(
  $q$ select public.update_order_status((select id from public.orders
                                          where idempotency_key = 'idem-213-0001'), 'cancelled') $q$,
  '22023', 'CANCEL_REASON_REQUIRED', 'cancelling requires a reason');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is(
  public.update_order_status((select id from public.orders
                               where idempotency_key = 'idem-213-0001'),
                             'cancelled', 'طلب العميل الإلغاء') ->> 'status',
  'cancelled', 'a super admin can cancel a preparing order with a reason');
reset role;
set local request.jwt.claims = '';

select isnt((select cancelled_at from public.orders
              where idempotency_key = 'idem-213-0001'), null,
  'cancelled_at is stamped');
select is((select cancellation_reason from public.orders
            where idempotency_key = 'idem-213-0001'), 'طلب العميل الإلغاء',
  'the cancellation reason is stored');

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(
  $q$ select public.update_order_status('ee000000-0000-0000-0000-000000000001', 'cancelled', 'متأخر') $q$,
  '23514', 'ORDER_TRANSITION_NOT_ALLOWED', 'a delivered order is final');
reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
