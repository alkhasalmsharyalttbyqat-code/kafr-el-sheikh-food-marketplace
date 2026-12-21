-- Team management: owner/manager only, no self-escalation, owner always kept.
begin;
\ir fixtures_rls.psql
select plan(10);

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.restaurant_members), 3::bigint,
  'owner sees the whole team of their restaurant');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.restaurant_members), 3::bigint,
  'staff sees colleagues of their restaurant');

select throws_ok($q$
  insert into public.restaurant_members (restaurant_id, user_id, role)
  values ('f1000000-0000-0000-0000-000000000001',
          'c1000000-0000-0000-0000-000000000001', 'staff')
$q$, '42501', null, 'staff cannot add team members');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.restaurant_members), 0::bigint,
  'customer sees no team rows');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated"}';

with u as (
  insert into public.restaurant_members (restaurant_id, user_id, role)
  values ('f1000000-0000-0000-0000-000000000001',
          'c1000000-0000-0000-0000-000000000001', 'staff') returning 1
)
select is((select count(*) from u), 1::bigint, 'manager may add a staff member');

select throws_ok($q$
  insert into public.restaurant_members (restaurant_id, user_id, role)
  values ('f1000000-0000-0000-0000-000000000001',
          'c2000000-0000-0000-0000-000000000002', 'owner')
$q$, '42501', null, 'manager cannot promote anyone to owner');

select throws_ok($q$
  update public.restaurant_members set role = 'staff'
  where user_id = 'e2000000-0000-0000-0000-000000000002'
$q$, '42501', null, 'manager cannot change their own role');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok($q$
  delete from public.restaurant_members
  where id = 'd1000000-0000-0000-0000-000000000001'
$q$, '23514', null, 'the last owner cannot be removed');

with u as (
  delete from public.restaurant_members
  where id = 'd3000000-0000-0000-0000-000000000003' returning 1
)
select is((select count(*) from u), 1::bigint, 'owner may remove a staff member');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select throws_ok($q$
  insert into public.restaurant_members (restaurant_id, user_id, role)
  values ('f1000000-0000-0000-0000-000000000001',
          'c2000000-0000-0000-0000-000000000002', 'staff')
$q$, '42501', null, 'city admin cannot manage restaurant teams');

reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
