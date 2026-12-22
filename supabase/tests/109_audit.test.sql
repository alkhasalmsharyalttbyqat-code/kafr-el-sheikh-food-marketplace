-- S11: administrative changes land in the audit trail with actor and diff.
begin;
\ir fixtures_rls.psql
select plan(5);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

with u as (
  update public.restaurants set name_ar = 'مطعم أ المعتمد'
  where id = 'f1000000-0000-0000-0000-000000000001' returning 1
)
select is((select count(*) from u), 1::bigint, 'admin updates the restaurant');

select is((
  select count(*) from public.audit_log
  where entity_type = 'restaurants'
    and entity_id = 'f1000000-0000-0000-0000-000000000001'
    and actor_id = 'a1000000-0000-0000-0000-000000000001'
    and action = 'update'
), 1::bigint, 'the change is audited with the acting admin');

select ok((
  select before is not null and after is not null
  from public.audit_log
  where entity_type = 'restaurants'
    and entity_id = 'f1000000-0000-0000-0000-000000000001'
    and action = 'update'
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
