-- P3: signup bootstrap creates the profile and only the customer role.
begin;
select plan(9);

insert into auth.users (
  id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at
) values (
  '90000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'new-signup@example.test',
  '{"full_name": "مستخدم جديد", "role": "super_admin", "platform_role": "super_admin"}'::jsonb,
  now(), now()
);

select is((select count(*) from public.profiles
            where id = '90000000-0000-0000-0000-000000000001'), 1::bigint,
  'the trigger creates the profile');
select is((select full_name from public.profiles
            where id = '90000000-0000-0000-0000-000000000001'), 'مستخدم جديد',
  'the display name comes from metadata');
select is((select email from public.profiles
            where id = '90000000-0000-0000-0000-000000000001'), 'new-signup@example.test',
  'the email is copied from auth');
select is((select count(*) from public.user_platform_roles
            where user_id = '90000000-0000-0000-0000-000000000001'), 1::bigint,
  'exactly one platform role is assigned');
select is((select role from public.user_platform_roles
            where user_id = '90000000-0000-0000-0000-000000000001'), 'customer',
  'the assigned role is customer');
select is((select count(*) from public.user_platform_roles
            where user_id = '90000000-0000-0000-0000-000000000001'
              and role in ('admin', 'super_admin')), 0::bigint,
  'metadata cannot grant an administrative role');
select is((select count(*) from public.restaurant_members
            where user_id = '90000000-0000-0000-0000-000000000001'), 0::bigint,
  'a new account owns no restaurant');
select ok(exists (
  select 1 from public.audit_log
  where entity_type = 'user_platform_roles'
    and after ->> 'user_id' = '90000000-0000-0000-0000-000000000001'
), 'the role assignment is audited');

insert into auth.users (
  id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at
) values (
  '90000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'short-name@example.test', '{"full_name": "x"}'::jsonb, now(), now()
);

select is((select full_name from public.profiles
            where id = '90000000-0000-0000-0000-000000000002'), null,
  'an invalid display name is dropped instead of stored');

select * from finish();
rollback;
