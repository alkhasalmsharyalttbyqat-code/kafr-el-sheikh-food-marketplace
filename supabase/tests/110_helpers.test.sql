-- The app.* helpers are the single source of authorization truth.
begin;
\ir fixtures_rls.psql
select plan(15);

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(app.is_restaurant_member('f1000000-0000-0000-0000-000000000001', array['owner']), true,
  'owner is a member');
select is(app.is_restaurant_member('f2000000-0000-0000-0000-000000000002', array['owner']), false,
  'owner is not a member of another restaurant');
select is(app.is_restaurant_manager('f1000000-0000-0000-0000-000000000001'), true,
  'owner counts as manager');
select is(app.is_super_admin(), false, 'owner is not a super admin');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is(app.is_restaurant_manager('f1000000-0000-0000-0000-000000000001'), false,
  'staff is not a manager');
select is(app.is_restaurant_staff('f1000000-0000-0000-0000-000000000001'), true,
  'staff is staff');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(app.is_city_admin('b1000000-0000-0000-0000-00000000000a'), true,
  'admin governs their city');
select is(app.is_city_admin('b2000000-0000-0000-0000-00000000000b'), false,
  'admin does not govern another city');
select is(app.is_super_admin(), false, 'admin is not a super admin');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"50000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(app.is_super_admin(), true, 'super admin is detected from the database');
select is(app.is_city_admin('b2000000-0000-0000-0000-00000000000b'), true,
  'super admin governs every city');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(app.can_read_order('ee000000-0000-0000-0000-000000000001'), true,
  'customer can read their own order');
select is(app.can_read_order('ee000000-0000-0000-0000-000000000002'), false,
  'customer cannot read a foreign order');
reset role;
set local request.jwt.claims = '';

select is(app.try_uuid('not-a-uuid'), null, 'try_uuid rejects garbage');

select is((
  select count(*) from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app' and p.prosecdef
    and not exists (
      select 1 from unnest(p.proconfig) c where c = 'search_path=""'
    )
), 0::bigint, 'every app helper is SECURITY DEFINER with a pinned search_path');

select * from finish();
rollback;
