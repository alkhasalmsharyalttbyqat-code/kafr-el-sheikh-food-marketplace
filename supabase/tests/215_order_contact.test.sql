-- P6: the customer's phone is reachable for one order, by the people who deliver it.
begin;
\ir fixtures_rls.psql
select plan(13);

update public.profiles set phone = '+201000000001'
where id = 'c1000000-0000-0000-0000-000000000001';

-- ── The shop that owns the order ────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';

select is(
  public.order_contact('ee000000-0000-0000-0000-000000000001') ->> 'full_name',
  'عميل أ', 'staff read the customer name for their own order');
select is(
  public.order_contact('ee000000-0000-0000-0000-000000000001') ->> 'phone',
  '+201000000001', 'staff read the customer phone for their own order');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(
  public.order_contact('ee000000-0000-0000-0000-000000000001') ->> 'phone',
  '+201000000001', 'the owner reads the same contact');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(
  public.order_contact('ee000000-0000-0000-0000-000000000001') ->> 'phone',
  '+201000000001', 'a manager reads the same contact');
reset role;
set local request.jwt.claims = '';

-- A profile without a phone is not an error.
set local role authenticated;
set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';
select is(
  public.order_contact('ee000000-0000-0000-0000-000000000003') ->> 'phone',
  null, 'a missing phone comes back as null instead of failing');
select is(
  public.order_contact('ee000000-0000-0000-0000-000000000003') ->> 'full_name',
  'عميل ب', 'the name is still returned when the phone is missing');
reset role;
set local request.jwt.claims = '';

-- ── Everyone else ───────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok(
  $q$ select public.order_contact('ee000000-0000-0000-0000-000000000001') $q$,
  '42501', 'FORBIDDEN', 'another restaurant cannot read the contact');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok(
  $q$ select public.order_contact('ee000000-0000-0000-0000-000000000001') $q$,
  '42501', 'FORBIDDEN', 'the customer is not the audience of this function');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(
  $q$ select public.order_contact('ee000000-0000-0000-0000-000000000001') $q$,
  '42501', 'FORBIDDEN', 'an unrelated customer cannot read the contact');
reset role;
set local request.jwt.claims = '';

-- ── Administrators: city scope only ─────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is(
  public.order_contact('ee000000-0000-0000-0000-000000000001') ->> 'phone',
  '+201000000001', 'the city administrator can call the customer');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';
select throws_ok(
  $q$ select public.order_contact('ee000000-0000-0000-0000-000000000001') $q$,
  '42501', 'FORBIDDEN', 'an administrator of another city cannot');
reset role;
set local request.jwt.claims = '';

-- ── Input handling and anonymous callers ────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(
  $q$ select public.order_contact('00000000-0000-0000-0000-0000000000ff') $q$,
  'P0002', 'ORDER_NOT_FOUND', 'an unknown order is reported as not found');
reset role;
set local request.jwt.claims = '';

set local role anon;
set local request.jwt.claims = '';
select throws_ok(
  $q$ select public.order_contact('ee000000-0000-0000-0000-000000000001') $q$,
  '42501', null, 'anonymous callers have no execute grant');
reset role;

select * from finish();
rollback;
