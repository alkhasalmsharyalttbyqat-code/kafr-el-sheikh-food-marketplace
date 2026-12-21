-- P5: retries and races create exactly one order per idempotency key.
begin;
\ir fixtures_rls.psql
select plan(16);

insert into public.restaurant_delivery_zones
  (restaurant_id, zone_id, delivery_fee_piastres, min_order_piastres, eta_minutes)
values ('f1000000-0000-0000-0000-000000000001',
        'b1100000-0000-0000-0000-000000000001', 1500, 0, 40);

insert into public.menu_items (id, category_id, restaurant_id, name_ar, price_piastres)
values ('ab000000-0000-0000-0000-0000000000f5', 'aa000000-0000-0000-0000-000000000001',
        'f1000000-0000-0000-0000-000000000001', 'وجبة كاملة', 10000);

insert into public.settings (key, city_id, value)
values ('orders.rate_limit_per_minute', 'b1000000-0000-0000-0000-00000000000a', '100'::jsonb);

create function pg_temp.payload(p_item uuid, p_qty integer default 1)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'restaurant_id', 'f1000000-0000-0000-0000-000000000001',
    'zone_id', 'b1100000-0000-0000-0000-000000000001',
    'address_id', 'ad000000-0000-0000-0000-000000000001',
    'items', jsonb_build_array(
      jsonb_build_object('menu_item_id', p_item, 'quantity', p_qty,
                         'option_choice_ids', '[]'::jsonb))
  );
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

-- ── A retry returns the first order instead of creating a second one ────────
select public.place_order(
  pg_temp.payload('ab000000-0000-0000-0000-0000000000f5'), 'idem-212-0001') as first
\gset

select public.place_order(
  pg_temp.payload('ab000000-0000-0000-0000-0000000000f5'), 'idem-212-0001') as retry
\gset

select is((:'retry'::jsonb ->> 'order_id'), (:'first'::jsonb ->> 'order_id'),
  'a retry returns the same order id');
select is((:'retry'::jsonb ->> 'order_number'), (:'first'::jsonb ->> 'order_number'),
  'a retry returns the same order number');
select is((:'retry'::jsonb ->> 'replayed'), 'true', 'a retry is flagged as a replay');
select is((:'first'::jsonb ->> 'replayed'), 'false', 'the first call is not a replay');

-- A different cart under the same key is still the same order.
select is(
  public.place_order(pg_temp.payload('ab000000-0000-0000-0000-0000000000f5', 5),
                     'idem-212-0001') ->> 'order_id',
  (:'first'::jsonb ->> 'order_id'),
  'the key wins over the payload on a retry');

reset role;
set local request.jwt.claims = '';

select is((select count(*)::int from public.orders where idempotency_key = 'idem-212-0001'), 1,
  'only one order exists for the key');
select is((select count(*)::int from public.order_items oi
            join public.orders o on o.id = oi.order_id
           where o.idempotency_key = 'idem-212-0001'), 1,
  'the retry did not duplicate the order lines');

-- ── The unique index is the last line of defence ────────────────────────────
select throws_ok(
  $q$ insert into public.orders (city_id, restaurant_id, customer_id, zone_id,
        subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres,
        address_snapshot, idempotency_key)
      values ('b1000000-0000-0000-0000-00000000000a', 'f1000000-0000-0000-0000-000000000001',
              'c1000000-0000-0000-0000-000000000001', 'b1100000-0000-0000-0000-000000000001',
              100, 0, 0, 100, '{}'::jsonb, 'idem-212-0001') $q$,
  '23505', null, 'the database rejects a second row with the same key');

-- ── A failure in the last step leaves nothing behind ────────────────────────
-- place_order writes the order, its lines, the redemption and then the outbox
-- event. Failing the last step must roll the whole call back.
create function pg_temp.fail_outbox() returns trigger language plpgsql as $$
begin
  if current_setting('test.fail_outbox', true) = 'on' then
    raise exception 'OUTBOX_DOWN' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger fail_outbox before insert on public.outbox_events
  for each row execute function pg_temp.fail_outbox();

select set_config('test.fail_outbox', 'on', true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok(
  $q$ select public.place_order(pg_temp.payload('ab000000-0000-0000-0000-0000000000f5'),
                                'idem-212-atomic') $q$,
  'P0001', 'OUTBOX_DOWN', 'a failure in a later step aborts the whole call');

reset role;
set local request.jwt.claims = '';
select set_config('test.fail_outbox', 'off', true);
drop trigger fail_outbox on public.outbox_events;

select is((select count(*)::int from public.orders where idempotency_key = 'idem-212-atomic'), 0,
  'the rolled back call left no order row');
select is((select count(*)::int from public.order_status_history
            where order_id not in (select id from public.orders)), 0,
  'the rolled back call left no status history behind');
select is((select count(*)::int from public.audit_log
            where action = 'order.place' and after ->> 'order_number' like 'KFS-%'
              and entity_id not in (select id from public.orders)), 0,
  'the rolled back call left no audit row behind');

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  public.place_order(pg_temp.payload('ab000000-0000-0000-0000-0000000000f5'),
                     'idem-212-atomic') ->> 'replayed',
  'false', 'the key is usable again once the failing step is fixed');

-- ── A failed attempt does not burn the key ──────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok(
  $q$ select public.place_order(
       pg_temp.payload('ab000000-0000-0000-0000-000000000002'), 'idem-212-retry') $q$,
  '23514', 'ITEM_UNAVAILABLE', 'a rejected attempt fails before anything is written');

select is(
  public.place_order(pg_temp.payload('ab000000-0000-0000-0000-0000000000f5'),
                     'idem-212-retry') ->> 'replayed',
  'false', 'the same key can be used again after a rejected attempt');

select throws_ok(
  $q$ select public.place_order(
       pg_temp.payload('ab000000-0000-0000-0000-0000000000f5'),
       repeat('k', 129)) $q$,
  '22023', 'IDEMPOTENCY_KEY_INVALID', 'an idempotency key longer than 128 characters is rejected');

select * from finish();
rollback;
