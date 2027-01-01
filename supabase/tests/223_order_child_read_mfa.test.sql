-- PR-S1 · Administrative order-detail reads need aal2.
--
-- The parent order is gated in `orders_select`; these assertions cover the four
-- child paths that used `app.can_read_order` / `app.can_read_order_item` and
-- would otherwise let an aal1 city administrator read the details of an order
-- they cannot see. Customer, staff and owner branches must keep their old
-- access, and the super admin still follows the same aal2 rule.

begin;
\ir fixtures_rls.psql

-- Extra child rows for the three fixture orders. Inserted as the superuser so
-- the test can prove that RLS, not missing data, is what hides them.
insert into public.order_status_history (id, order_id, from_status, to_status, changed_by, note) values
  ('ae000000-0000-0000-0000-000000000001', 'ee000000-0000-0000-0000-000000000001',
   'pending', 'confirmed', 'e3000000-0000-0000-0000-000000000003', 'تأكيد أ'),
  ('ae000000-0000-0000-0000-000000000002', 'ee000000-0000-0000-0000-000000000002',
   'confirmed', 'delivered', 'e3000000-0000-0000-0000-000000000003', 'تسليم ب'),
  ('ae000000-0000-0000-0000-000000000003', 'ee000000-0000-0000-0000-000000000003',
   'pending', 'confirmed', 'e4000000-0000-0000-0000-000000000004', 'تأكيد ج');

insert into public.order_item_options (id, order_item_id, option_choice_id, name_snapshot, price_delta_piastres) values
  ('af000000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001',
   null, 'إضافة أ', 500),
  ('af000000-0000-0000-0000-000000000002', 'ac000000-0000-0000-0000-000000000002',
   null, 'إضافة ب', 500),
  ('af000000-0000-0000-0000-000000000003', 'ac000000-0000-0000-0000-000000000003',
   null, 'إضافة ج', 500);

insert into public.coupon_redemptions (id, coupon_id, user_id, order_id) values
  ('cf000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000001',
   'c1000000-0000-0000-0000-000000000001', 'ee000000-0000-0000-0000-000000000001'),
  ('cf000000-0000-0000-0000-000000000002', 'cc000000-0000-0000-0000-000000000002',
   'c2000000-0000-0000-0000-000000000002', 'ee000000-0000-0000-0000-000000000002');

select plan(55);

-- ── City A administrator, aal1: no parent and no child rows ──────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 city admin reads no parent orders');

select is((select count(*) from public.order_items
            where id in ('ac000000-0000-0000-0000-000000000001',
                         'ac000000-0000-0000-0000-000000000002',
                         'ac000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 city admin reads no order items');

select is((select count(*) from public.order_status_history
            where id in ('ae000000-0000-0000-0000-000000000001',
                         'ae000000-0000-0000-0000-000000000002',
                         'ae000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 city admin reads no order status history');

select is((select count(*) from public.order_item_options
            where id in ('af000000-0000-0000-0000-000000000001',
                         'af000000-0000-0000-0000-000000000002',
                         'af000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 city admin reads no order item options');

select is((select count(*) from public.coupon_redemptions
            where id in ('cf000000-0000-0000-0000-000000000001',
                         'cf000000-0000-0000-0000-000000000002')), 0::bigint,
  'aal1 city admin reads no coupon redemptions');

select is(app.can_read_order('ee000000-0000-0000-0000-000000000001'), false,
  'aal1 city admin cannot read an order through the helper');
select is(app.can_read_order_item('ac000000-0000-0000-0000-000000000001'), false,
  'aal1 city admin cannot read an order item through the helper');

-- ── City A administrator, aal2: only city A rows ────────────────────────────
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 2::bigint,
  'aal2 city admin reads the orders of their city');

select is((select count(*) from public.order_items
            where id in ('ac000000-0000-0000-0000-000000000001',
                         'ac000000-0000-0000-0000-000000000002',
                         'ac000000-0000-0000-0000-000000000003')), 2::bigint,
  'aal2 city admin reads the order items of their city');

select is((select count(*) from public.order_status_history
            where id in ('ae000000-0000-0000-0000-000000000001',
                         'ae000000-0000-0000-0000-000000000002',
                         'ae000000-0000-0000-0000-000000000003')), 2::bigint,
  'aal2 city admin reads the status history of their city');

select is((select count(*) from public.order_item_options
            where id in ('af000000-0000-0000-0000-000000000001',
                         'af000000-0000-0000-0000-000000000002',
                         'af000000-0000-0000-0000-000000000003')), 2::bigint,
  'aal2 city admin reads the item options of their city');

select is((select count(*) from public.coupon_redemptions
            where id in ('cf000000-0000-0000-0000-000000000001',
                         'cf000000-0000-0000-0000-000000000002')), 2::bigint,
  'aal2 city admin reads the coupon redemptions of their city');

select is(app.can_read_order('ee000000-0000-0000-0000-000000000001'), true,
  'aal2 city admin reads an order through the helper');
select is(app.can_read_order('ee000000-0000-0000-0000-000000000003'), false,
  'aal2 city admin cannot read another city through the helper');
select is(app.can_read_order_item('ac000000-0000-0000-0000-000000000001'), true,
  'aal2 city admin reads an order item through the helper');
select is(app.can_read_order_item('ac000000-0000-0000-0000-000000000003'), false,
  'aal2 city admin cannot read another city item through the helper');

-- ── City B administrator, aal2: the mirror image ─────────────────────────────
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 1::bigint,
  'aal2 city B admin reads only the city B order');

select is((select count(*) from public.order_items
            where id in ('ac000000-0000-0000-0000-000000000001',
                         'ac000000-0000-0000-0000-000000000002',
                         'ac000000-0000-0000-0000-000000000003')), 1::bigint,
  'aal2 city B admin reads only the city B item');

select is((select count(*) from public.order_status_history
            where id in ('ae000000-0000-0000-0000-000000000001',
                         'ae000000-0000-0000-0000-000000000002',
                         'ae000000-0000-0000-0000-000000000003')), 1::bigint,
  'aal2 city B admin reads only the city B status history');

select is((select count(*) from public.order_item_options
            where id in ('af000000-0000-0000-0000-000000000001',
                         'af000000-0000-0000-0000-000000000002',
                         'af000000-0000-0000-0000-000000000003')), 1::bigint,
  'aal2 city B admin reads only the city B item option');

select is((select count(*) from public.coupon_redemptions
            where id in ('cf000000-0000-0000-0000-000000000001',
                         'cf000000-0000-0000-0000-000000000002')), 0::bigint,
  'aal2 city B admin reads no city A coupon redemption');

select is(app.can_read_order('ee000000-0000-0000-0000-000000000001'), false,
  'aal2 city B admin cannot read a city A order through the helper');

-- ── Restaurant owner keeps the merchant branch ──────────────────────────────
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 2::bigint,
  'owner reads the orders of their restaurant');
select is((select count(*) from public.order_items
            where id in ('ac000000-0000-0000-0000-000000000001',
                         'ac000000-0000-0000-0000-000000000002',
                         'ac000000-0000-0000-0000-000000000003')), 2::bigint,
  'owner reads the order items of their restaurant');
select is((select count(*) from public.order_status_history
            where id in ('ae000000-0000-0000-0000-000000000001',
                         'ae000000-0000-0000-0000-000000000002',
                         'ae000000-0000-0000-0000-000000000003')), 2::bigint,
  'owner reads the status history of their restaurant');
select is((select count(*) from public.order_item_options
            where id in ('af000000-0000-0000-0000-000000000001',
                         'af000000-0000-0000-0000-000000000002',
                         'af000000-0000-0000-0000-000000000003')), 2::bigint,
  'owner reads the item options of their restaurant');
select is((select count(*) from public.coupon_redemptions
            where id in ('cf000000-0000-0000-0000-000000000001',
                         'cf000000-0000-0000-0000-000000000002')), 2::bigint,
  'owner reads the coupon redemptions of their restaurant');

-- ── Staff keeps the same merchant branch ────────────────────────────────────
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 2::bigint,
  'staff reads the orders of their restaurant');
select is((select count(*) from public.order_items
            where id in ('ac000000-0000-0000-0000-000000000001',
                         'ac000000-0000-0000-0000-000000000002',
                         'ac000000-0000-0000-0000-000000000003')), 2::bigint,
  'staff reads the order items of their restaurant');
select is((select count(*) from public.order_status_history
            where id in ('ae000000-0000-0000-0000-000000000001',
                         'ae000000-0000-0000-0000-000000000002',
                         'ae000000-0000-0000-0000-000000000003')), 2::bigint,
  'staff reads the status history of their restaurant');
select is((select count(*) from public.order_item_options
            where id in ('af000000-0000-0000-0000-000000000001',
                         'af000000-0000-0000-0000-000000000002',
                         'af000000-0000-0000-0000-000000000003')), 2::bigint,
  'staff reads the item options of their restaurant');
select is((select count(*) from public.coupon_redemptions
            where id in ('cf000000-0000-0000-0000-000000000001',
                         'cf000000-0000-0000-0000-000000000002')), 2::bigint,
  'staff reads the coupon redemptions of their restaurant');

-- ── Customer: own order only, no foreign order details ──────────────────────
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.orders
            where id = 'ee000000-0000-0000-0000-000000000001'), 1::bigint,
  'customer reads their own order');
select is((select count(*) from public.order_items
            where id = 'ac000000-0000-0000-0000-000000000001'), 1::bigint,
  'customer reads their own order item');
select is((select count(*) from public.order_status_history
            where id = 'ae000000-0000-0000-0000-000000000001'), 1::bigint,
  'customer reads their own status history');
select is((select count(*) from public.order_item_options
            where id = 'af000000-0000-0000-0000-000000000001'), 1::bigint,
  'customer reads their own item option');
select is((select count(*) from public.coupon_redemptions
            where id = 'cf000000-0000-0000-0000-000000000001'), 1::bigint,
  'customer reads their own coupon redemption');

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 0::bigint,
  'customer reads no foreign order');
select is((select count(*) from public.order_items
            where id in ('ac000000-0000-0000-0000-000000000002',
                         'ac000000-0000-0000-0000-000000000003')), 0::bigint,
  'customer reads no foreign order item');
select is((select count(*) from public.order_status_history
            where id in ('ae000000-0000-0000-0000-000000000002',
                         'ae000000-0000-0000-0000-000000000003')), 0::bigint,
  'customer reads no foreign status history');
select is((select count(*) from public.order_item_options
            where id in ('af000000-0000-0000-0000-000000000002',
                         'af000000-0000-0000-0000-000000000003')), 0::bigint,
  'customer reads no foreign item option');
select is((select count(*) from public.coupon_redemptions
            where id = 'cf000000-0000-0000-0000-000000000002'), 0::bigint,
  'customer reads no foreign coupon redemption');

-- ── Super admin follows the same aal2 rule ──────────────────────────────────
reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 super admin reads no orders');
select is((select count(*) from public.order_items
            where id in ('ac000000-0000-0000-0000-000000000001',
                         'ac000000-0000-0000-0000-000000000002',
                         'ac000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 super admin reads no order items');
select is((select count(*) from public.order_status_history
            where id in ('ae000000-0000-0000-0000-000000000001',
                         'ae000000-0000-0000-0000-000000000002',
                         'ae000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 super admin reads no status history');
select is((select count(*) from public.order_item_options
            where id in ('af000000-0000-0000-0000-000000000001',
                         'af000000-0000-0000-0000-000000000002',
                         'af000000-0000-0000-0000-000000000003')), 0::bigint,
  'aal1 super admin reads no item options');
select is((select count(*) from public.coupon_redemptions
            where id in ('cf000000-0000-0000-0000-000000000001',
                         'cf000000-0000-0000-0000-000000000002')), 0::bigint,
  'aal1 super admin reads no coupon redemptions');
select is(app.can_read_order('ee000000-0000-0000-0000-000000000001'), false,
  'aal1 super admin cannot read an order through the helper');

reset role;
set local request.jwt.claims = '';
set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.orders
            where id in ('ee000000-0000-0000-0000-000000000001',
                         'ee000000-0000-0000-0000-000000000002',
                         'ee000000-0000-0000-0000-000000000003')), 3::bigint,
  'aal2 super admin reads every order');
select is((select count(*) from public.order_items
            where id in ('ac000000-0000-0000-0000-000000000001',
                         'ac000000-0000-0000-0000-000000000002',
                         'ac000000-0000-0000-0000-000000000003')), 3::bigint,
  'aal2 super admin reads every order item');
select is((select count(*) from public.order_status_history
            where id in ('ae000000-0000-0000-0000-000000000001',
                         'ae000000-0000-0000-0000-000000000002',
                         'ae000000-0000-0000-0000-000000000003')), 3::bigint,
  'aal2 super admin reads every status history');
select is((select count(*) from public.order_item_options
            where id in ('af000000-0000-0000-0000-000000000001',
                         'af000000-0000-0000-0000-000000000002',
                         'af000000-0000-0000-0000-000000000003')), 3::bigint,
  'aal2 super admin reads every item option');
select is((select count(*) from public.coupon_redemptions
            where id in ('cf000000-0000-0000-0000-000000000001',
                         'cf000000-0000-0000-0000-000000000002')), 2::bigint,
  'aal2 super admin reads every coupon redemption');
select is(app.can_read_order('ee000000-0000-0000-0000-000000000003'), true,
  'aal2 super admin reads another city order through the helper');

-- ── Anonymous visitors have no order-table grant ────────────────────────────
reset role;
set local request.jwt.claims = '';
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok($q$
  select count(*) from public.orders
$q$, '42501', null, 'anonymous visitors cannot read orders');

select * from finish();
rollback;
