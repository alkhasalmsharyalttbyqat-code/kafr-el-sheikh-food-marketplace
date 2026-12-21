-- Every status change is recorded, and only status changes are recorded.
begin;
\ir fixtures.psql
select plan(4);

select is(
  (select count(*) from public.order_status_history
    where order_id = '99999999-0000-0000-0000-00000000000a'
      and from_status is null and to_status = 'pending'),
  1::bigint, 'order creation is recorded with a null from_status');

update public.orders set status = 'confirmed'
where id = '99999999-0000-0000-0000-00000000000a';

select is(
  (select count(*) from public.order_status_history
    where order_id = '99999999-0000-0000-0000-00000000000a'
      and from_status = 'pending' and to_status = 'confirmed'),
  1::bigint, 'the transition is recorded');

update public.orders set customer_note = 'بدون بصل'
where id = '99999999-0000-0000-0000-00000000000a';

select is(
  (select count(*) from public.order_status_history
    where order_id = '99999999-0000-0000-0000-00000000000a'),
  2::bigint, 'a non-status update adds no history row');

select is(
  (select count(*) from public.order_status_history
    where order_id = '99999999-0000-0000-0000-00000000000a' and changed_by is null),
  2::bigint, 'without a JWT the actor is recorded as null');

select * from finish();
rollback;
