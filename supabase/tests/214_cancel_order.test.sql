-- P5: cancelling is bounded by role and by time, and it always leaves a trail.
begin;
\ir fixtures_rls.psql
select plan(17);

insert into public.restaurant_delivery_zones
  (restaurant_id, zone_id, delivery_fee_piastres, min_order_piastres, eta_minutes)
values ('f1000000-0000-0000-0000-000000000001',
        'b1100000-0000-0000-0000-000000000001', 1500, 0, 40);

insert into public.menu_items (id, category_id, restaurant_id, name_ar, price_piastres)
values ('ab000000-0000-0000-0000-0000000000f5', 'aa000000-0000-0000-0000-000000000001',
        'f1000000-0000-0000-0000-000000000001', 'وجبة كاملة', 10000);

insert into public.settings (key, city_id, value)
values ('orders.rate_limit_per_minute', 'b1000000-0000-0000-0000-00000000000a', '100'::jsonb);

create function pg_temp.payload(p_address uuid) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'restaurant_id', 'f1000000-0000-0000-0000-000000000001',
    'zone_id', 'b1100000-0000-0000-0000-000000000001',
    'address_id', p_address,
    'items', jsonb_build_array(jsonb_build_object(
      'menu_item_id', 'ab000000-0000-0000-0000-0000000000f5',
      'quantity', 1, 'option_choice_ids', '[]'::jsonb))
  );
$$;

-- ── The customer cancels their own pending order ────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  public.cancel_order('ee000000-0000-0000-0000-000000000001', 'طلبت بالخطأ') ->> 'status',
  'cancelled', 'a customer can cancel their own pending order');
reset role;
set local request.jwt.claims = '';

select isnt((select cancelled_at from public.orders where id = 'ee000000-0000-0000-0000-000000000001'),
  null, 'cancelled_at is stamped');
select is((select cancellation_reason from public.orders
            where id = 'ee000000-0000-0000-0000-000000000001'), 'طلبت بالخطأ',
  'the reason is stored');
select is((select count(*)::int from public.order_status_history
            where order_id = 'ee000000-0000-0000-0000-000000000001'
              and from_status = 'pending' and to_status = 'cancelled'), 1,
  'the cancellation is recorded in the trail');
select is((select count(*)::int from public.audit_log
            where action = 'order.cancel'
              and entity_id = 'ee000000-0000-0000-0000-000000000001'), 1,
  'the cancellation is audited');
select is((select count(*)::int from public.outbox_events
            where type = 'order.cancelled'
              and payload ->> 'order_id' = 'ee000000-0000-0000-0000-000000000001'), 1,
  'the cancellation queues a notification event');
select ok(
  (select revoked_at is not null and shared_lat is null
     from public.order_location_shares
    where order_id = 'ee000000-0000-0000-0000-000000000001'),
  'cancelling wipes the shared location');

-- ── The restaurant and the administration ───────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';
select is(
  public.cancel_order('ee000000-0000-0000-0000-000000000003', 'المطبخ مغلق') ->> 'status',
  'cancelled', 'a restaurant can cancel its own pending order');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok(
  $q$ select public.cancel_order('ee000000-0000-0000-0000-000000000001', 'مرة أخرى') $q$,
  '23514', 'ORDER_ALREADY_CLOSED', 'a cancelled order cannot be cancelled twice');

select throws_ok(
  $q$ select public.cancel_order('00000000-0000-0000-0000-0000000000ff', 'غير موجود') $q$,
  'P0002', 'ORDER_NOT_FOUND', 'an unknown order is reported as not found');

reset role;
set local request.jwt.claims = '';

-- ── Three fresh orders for the remaining rules ──────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';

select public.place_order(pg_temp.payload('ad000000-0000-0000-0000-000000000002'),
                          'idem-214-0001') as o1
\gset
select public.place_order(pg_temp.payload('ad000000-0000-0000-0000-000000000002'),
                          'idem-214-0002') as o2
\gset
select public.place_order(pg_temp.payload('ad000000-0000-0000-0000-000000000002'),
                          'idem-214-0003') as o3
\gset
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select public.update_order_status((:'o1'::jsonb ->> 'order_id')::uuid, 'confirmed');
select public.update_order_status((:'o1'::jsonb ->> 'order_id')::uuid, 'preparing');
select public.update_order_status((:'o1'::jsonb ->> 'order_id')::uuid, 'out_for_delivery');

select throws_ok(
  $q$ select public.cancel_order((select id from public.orders where idempotency_key = 'idem-214-0001'),
                                 'خرج مع السائق') $q$,
  '23514', 'CANCEL_NOT_ALLOWED', 'the restaurant cannot cancel once the order left');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is(
  public.cancel_order((select id from public.orders where idempotency_key = 'idem-214-0001'),
                      'شكوى العميل') ->> 'status',
  'cancelled', 'the city administrator can still cancel an order on the way');
reset role;
set local request.jwt.claims = '';

-- ── Customer window ─────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select public.update_order_status((:'o2'::jsonb ->> 'order_id')::uuid, 'confirmed');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(
  $q$ select public.cancel_order((select id from public.orders where idempotency_key = 'idem-214-0002'),
                                 'بعد التأكيد') $q$,
  '23514', 'CANCEL_WINDOW_CLOSED', 'a customer cannot cancel a confirmed order');
reset role;
set local request.jwt.claims = '';

-- The order is still pending but older than the window.
update public.orders set placed_at = now() - interval '30 minutes'
where idempotency_key = 'idem-214-0003';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(
  $q$ select public.cancel_order((select id from public.orders where idempotency_key = 'idem-214-0003'),
                                 'متأخر جدًا') $q$,
  '23514', 'CANCEL_WINDOW_CLOSED', 'the customer window expires');
reset role;
set local request.jwt.claims = '';

-- ── Ownership and input ─────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
-- The order belongs to another customer, so it is hidden by RLS; the id is
-- passed explicitly to prove the RPC itself refuses the caller.
select throws_ok(
  format('select public.cancel_order(%L, %L)',
         (:'o3'::jsonb ->> 'order_id'), 'ليس طلبي'),
  '42501', 'FORBIDDEN', 'a customer cannot cancel somebody else''s order');

select throws_ok(
  format('select public.cancel_order(%L, %L)',
         (:'o3'::jsonb ->> 'order_id'), '   '),
  '22023', 'CANCEL_REASON_REQUIRED', 'a reason is mandatory');
reset role;
set local request.jwt.claims = '';

set local role anon;
set local request.jwt.claims = '';
select throws_ok(
  $q$ select public.cancel_order('ee000000-0000-0000-0000-000000000003', 'من مجهول') $q$,
  '42501', null, 'anonymous callers have no execute grant');
reset role;

select * from finish();
rollback;
