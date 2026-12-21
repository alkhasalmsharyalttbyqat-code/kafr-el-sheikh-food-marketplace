-- Append-only tables must reject UPDATE and DELETE.
begin;
\ir fixtures.psql

insert into public.audit_log (actor_id, action, entity_type, entity_id)
values ('22222222-2222-2222-2222-222222222222', 'restaurant.update',
        'restaurant', 'cccccccc-0000-0000-0000-00000000000a');

insert into public.consent_log (user_id, scope, order_id)
values ('11111111-1111-1111-1111-111111111111', 'order_location',
        '99999999-0000-0000-0000-00000000000a');

select plan(5);

select throws_ok($q$ update public.order_status_history set note = 'tampered' $q$,
  '42501', null, 'order history cannot be updated');
select throws_ok($q$ delete from public.order_status_history $q$,
  '42501', null, 'order history cannot be deleted');
select throws_ok($q$ update public.audit_log set action = 'tampered' $q$,
  '42501', null, 'audit log cannot be updated');
select throws_ok($q$ delete from public.audit_log $q$,
  '42501', null, 'audit log cannot be deleted');
select throws_ok($q$ update public.consent_log set scope = 'marketing' $q$,
  '42501', null, 'consent proof cannot be rewritten');

select * from finish();
rollback;
