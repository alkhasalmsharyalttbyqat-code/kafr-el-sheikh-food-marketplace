-- Orders: customer, restaurant staff, city admin and super admin scopes.
begin;
\ir fixtures_rls.psql
select plan(17);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.orders), 1::bigint, 'customer sees only their order');
select is((select count(*) from public.order_items), 1::bigint, 'customer sees only their order items');
select is((select count(*) from public.order_status_history), 1::bigint, 'customer sees only their status trail');
select is((select count(*) from public.order_items
            where order_id = 'ee000000-0000-0000-0000-000000000002'), 0::bigint,
  'customer cannot see another order items');
select throws_ok($q$
  insert into public.orders (city_id, restaurant_id, customer_id, zone_id,
    subtotal_piastres, delivery_fee_piastres, discount_piastres, total_piastres, address_snapshot)
  values ('b1000000-0000-0000-0000-00000000000a', 'f1000000-0000-0000-0000-000000000001',
    'c1000000-0000-0000-0000-000000000001', 'b1100000-0000-0000-0000-000000000001',
    100, 0, 0, 100, '{}'::jsonb)
$q$, '42501', null, 'direct order insert is denied');
select throws_ok($q$
  update public.orders set total_piastres = 1
  where id = 'ee000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'direct order update is denied');
select throws_ok($q$
  delete from public.orders where id = 'ee000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'direct order delete is denied');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.orders), 2::bigint, 'second customer sees their two orders');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.orders), 2::bigint, 'owner sees only their restaurant orders');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.orders), 2::bigint, 'staff sees their restaurant orders');
select is((select count(*) from public.order_items), 2::bigint, 'staff sees their restaurant order items');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';
select is((select count(*) from public.orders), 1::bigint, 'other restaurant owner sees only their own order');
select is((select count(*) from public.order_items
            where order_id = 'ee000000-0000-0000-0000-000000000001'), 0::bigint,
  'other restaurant cannot read foreign order items');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.orders), 2::bigint, 'city admin sees only their city orders');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.orders), 1::bigint, 'second city admin sees only their city order');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.orders), 3::bigint, 'super admin sees every order');
select is((select count(*) from public.order_items), 3::bigint, 'super admin sees every order item');

reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
