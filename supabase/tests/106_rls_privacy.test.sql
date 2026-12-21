-- D-08: location sharing is scoped, expiring and revoked with the order.
begin;
\ir fixtures_rls.psql
select plan(13);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.order_location_shares), 1::bigint,
  'customer sees their own location share');
select is((select count(*) from public.order_location_shares
            where customer_id = 'c2000000-0000-0000-0000-000000000002'), 0::bigint,
  'customer cannot see another customer location');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.order_location_shares
            where order_id = 'ee000000-0000-0000-0000-000000000001'), 1::bigint,
  'restaurant sees the share of its active order');
select is((select count(*) from public.order_location_shares
            where order_id = 'ee000000-0000-0000-0000-000000000002'), 0::bigint,
  'restaurant cannot see the share of a delivered order');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.order_location_shares), 1::bigint,
  'staff of the order restaurant sees the active share');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';
select is((select count(*) from public.order_location_shares), 0::bigint,
  'another restaurant sees no shares at all');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.order_location_shares), 2::bigint,
  'customer always sees their own shares, even expired ones');
reset role;
set local request.jwt.claims = '';

-- Closing the order revokes the share immediately. P5 added the transition
-- matrix, so the order walks the legal path instead of jumping to delivered.
update public.orders set status = 'confirmed'
where id = 'ee000000-0000-0000-0000-000000000001';
update public.orders set status = 'preparing'
where id = 'ee000000-0000-0000-0000-000000000001';
update public.orders set status = 'out_for_delivery'
where id = 'ee000000-0000-0000-0000-000000000001';
update public.orders set status = 'delivered'
where id = 'ee000000-0000-0000-0000-000000000001';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.order_location_shares), 0::bigint,
  'restaurant loses access as soon as the order is delivered');
reset role;
set local request.jwt.claims = '';

select is((select count(*) from public.order_location_shares
            where order_id = 'ee000000-0000-0000-0000-000000000001'
              and revoked_at is not null and shared_lat is null and shared_lng is null), 1::bigint,
  'revocation timestamp is set and coordinates are wiped');

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

with u as (
  insert into public.consent_log (user_id, scope, order_id)
  values ('c1000000-0000-0000-0000-000000000001', 'order_location',
          'ee000000-0000-0000-0000-000000000001') returning 1
)
select is((select count(*) from u), 1::bigint, 'customer can record their own consent');

select is((select count(*) from public.consent_log), 2::bigint,
  'customer sees only their own consent entries');

select throws_ok($q$
  insert into public.consent_log (user_id, scope)
  values ('c2000000-0000-0000-0000-000000000002', 'marketing')
$q$, '42501', null, 'customer cannot record consent for someone else');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.consent_log), 0::bigint,
  'restaurant cannot read consent records');
reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
