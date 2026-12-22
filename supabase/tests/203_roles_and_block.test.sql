-- P3: platform roles come from super admins only, blocking cuts access.
begin;
\ir fixtures_rls.psql

-- A brand-new account with no orders and no restaurant membership, used to
-- observe the city-admin scope in isolation.
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
values ('91000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
        'authenticated', 'authenticated', 'new-admin@example.test', now(), now());

select plan(13);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($q$
  select public.admin_grant_role('c1000000-0000-0000-0000-000000000001', 'admin',
    'b1000000-0000-0000-0000-00000000000a')
$q$, '42501', null, 'a customer cannot grant themselves a role');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select throws_ok($q$
  select public.admin_grant_role('c2000000-0000-0000-0000-000000000002', 'admin',
    'b1000000-0000-0000-0000-00000000000a')
$q$, '42501', null, 'a city admin cannot grant roles');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select public.admin_grant_role('91000000-0000-0000-0000-000000000001', 'admin',
            'b2000000-0000-0000-0000-00000000000b') ->> 'role'), 'admin',
  'a super admin grants a city admin role');
select throws_ok($q$
  select public.admin_grant_role('91000000-0000-0000-0000-000000000001', 'admin', null)
$q$, '22023', null, 'the admin role requires a city');
select throws_ok($q$
  select public.admin_grant_role('91000000-0000-0000-0000-000000000001', 'owner', null)
$q$, '22023', null, 'unknown roles are rejected');
select throws_ok($q$
  select public.admin_set_blocked('50000000-0000-0000-0000-000000000001', true)
$q$, '22023', null, 'a super admin cannot block themselves');

select is((select public.admin_set_blocked('c1000000-0000-0000-0000-000000000001', true) ->> 'is_blocked'),
  'true', 'a super admin can block an account');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"91000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.orders), 1::bigint,
  'the freshly granted city admin sees their city orders');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.orders), 0::bigint,
  'a blocked customer loses access to their own orders');
select throws_ok($q$
  insert into public.addresses (user_id, city_id, zone_id, label, address_text)
  values ('c1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-00000000000a',
          'b1100000-0000-0000-0000-000000000001', 'بيت', 'شارع جديد')
$q$, '42501', null, 'a blocked customer cannot write');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is((select public.admin_set_blocked('c1000000-0000-0000-0000-000000000001', false) ->> 'is_blocked'),
  'false', 'a super admin can unblock an account');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.orders), 1::bigint,
  'unblocking restores access');
reset role;
set local request.jwt.claims = '';

select is((select count(*) from public.audit_log
            where entity_type = 'user_platform_roles'
              and after ->> 'user_id' = '91000000-0000-0000-0000-000000000001'
              and after ->> 'role' = 'admin'), 1::bigint,
  'the role grant is audited');

select * from finish();
rollback;
