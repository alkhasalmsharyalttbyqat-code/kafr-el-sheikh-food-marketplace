-- Restaurant operations: owner/manager may edit, staff may read, others may not.
begin;
\ir fixtures_rls.psql
select plan(12);

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

with u as (
  update public.restaurants set name_ar = 'مطعم أ المحدث'
  where id = 'f1000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 1::bigint, 'owner may edit their restaurant profile');

select throws_ok($q$
  update public.restaurants set status = 'suspended'
  where id = 'f1000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'owner cannot change the approval status');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_approve_restaurant('f1000000-0000-0000-0000-000000000001', false, 'إيقاف مؤقت') ->> 'status'),
  'suspended', 'city admin may change status in their city through the RPC');

select throws_ok($q$
  update public.restaurants set status = 'suspended'
  where id = 'f1000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'a city admin cannot change status with a direct write');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';

with u as (
  update public.restaurants set name_ar = 'اختراق'
  where id = 'f1000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 0::bigint, 'other city admin cannot touch this restaurant');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated"}';

with u as (
  update public.menu_items set price_piastres = 4600
  where id = 'ab000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 1::bigint, 'manager may edit the menu');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

with u as (
  update public.menu_items set price_piastres = 1
  where id = 'ab000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 0::bigint, 'staff cannot edit the menu');

select throws_ok($q$
  insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres)
  values ('f1000000-0000-0000-0000-000000000001',
          'aa000000-0000-0000-0000-000000000001', 'طبق دخيل', 100)
$q$, '42501', null, 'staff cannot add menu items');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';

with u as (
  update public.menu_items set price_piastres = 1
  where id = 'ab000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 0::bigint, 'another restaurant cannot edit this menu');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

with u as (
  insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres)
  values ('f1000000-0000-0000-0000-000000000001',
          'aa000000-0000-0000-0000-000000000001', 'طبق جديد', 5000) returning 1
)
select is((select count(*) from u), 1::bigint, 'owner may add menu items');

reset role;
set local request.jwt.claims = '';

set local role anon;
select throws_ok($q$
  insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres)
  values ('f1000000-0000-0000-0000-000000000001',
          'aa000000-0000-0000-0000-000000000001', 'طبق مجهول', 100)
$q$, '42501', null, 'anonymous cannot add menu items');
select is((select count(*) from public.menu_items
            where id = 'ab000000-0000-0000-0000-000000000002'), 1::bigint,
  'anonymous still reads public menu items');
reset role;

select * from finish();
rollback;
