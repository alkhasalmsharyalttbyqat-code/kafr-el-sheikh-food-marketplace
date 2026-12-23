-- Profiles: self-service only, admin scope, no self-escalation.
begin;
\ir fixtures_rls.psql
select plan(12);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is((select count(*) from public.profiles), 1::bigint,
  'customer sees only their own profile');
select is((select count(*) from public.profiles
            where id = 'c2000000-0000-0000-0000-000000000002'), 0::bigint,
  'customer cannot read another customer profile');

with u as (
  update public.profiles set full_name = 'عميل أ المحدث'
  where id = 'c1000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 1::bigint, 'customer may edit their own name');

select throws_ok($q$
  update public.profiles set is_blocked = true
  where id = 'c1000000-0000-0000-0000-000000000001'
$q$, '42501', null, 'customer cannot change their own block flag');

with u as (
  update public.profiles set full_name = 'اختراق'
  where id = 'c2000000-0000-0000-0000-000000000002' returning 1
)
select is((select count(*) from u), 0::bigint, 'customer cannot edit another profile');

select throws_ok($q$
  insert into public.user_platform_roles (user_id, role, city_id)
  values ('c1000000-0000-0000-0000-000000000001', 'super_admin', null)
$q$, '42501', null, 'customer cannot grant themselves a platform role');

select is((select count(*) from public.user_platform_roles
            where role = 'customer'), 1::bigint,
  'customer holds exactly the customer role');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.profiles
            where id in ('c1000000-0000-0000-0000-000000000001',
                         'c2000000-0000-0000-0000-000000000002')), 2::bigint,
  'city admin sees customers who ordered in their city');
select is((select count(*) from public.profiles
            where id = 'e4000000-0000-0000-0000-000000000004'), 0::bigint,
  'city admin cannot see users from another city');
select is((select count(*) from public.user_platform_roles), 2::bigint,
  'city admin sees only their own role rows');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.profiles), 9::bigint,
  'super admin sees every profile');
select is((select count(*) from public.user_platform_roles), 12::bigint,
  'super admin sees every platform role');

reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
