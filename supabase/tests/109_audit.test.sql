-- S11: administrative changes land in the audit trail with actor and diff.
begin;
\ir fixtures_rls.psql
select plan(5);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is(
  (select public.admin_approve_restaurant('f1000000-0000-0000-0000-000000000001', false, 'إيقاف') ->> 'changed'),
  'true', 'admin updates the restaurant');

select is((
  select count(*) from public.audit_log
  where entity_id = 'f1000000-0000-0000-0000-000000000001'
    and actor_id = 'a1000000-0000-0000-0000-000000000001'
    and action = 'restaurant.suspend'
), 1::bigint, 'the change is audited with the acting admin');

select ok((
  select before is not null and after is not null
  from public.audit_log
  where entity_id = 'f1000000-0000-0000-0000-000000000001'
    and action = 'restaurant.suspend'
  limit 1
), 'the audit row keeps before and after snapshots');

select throws_ok($q$
  delete from public.audit_log
$q$, '42501', null, 'even an admin cannot delete audit rows');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($q$
  insert into public.audit_log (action, entity_type)
  values ('fake', 'orders')
$q$, '42501', null, 'customers cannot write audit rows');
reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
