-- P3: self-service restaurant onboarding requires city approval.
begin;
\ir fixtures_rls.psql
select plan(18);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  (select public.submit_restaurant_application(jsonb_build_object(
    'city_id', 'b1000000-0000-0000-0000-00000000000a',
    'restaurant_name_ar', 'مطعم العميل',
    'description_ar', 'مطعم تجريبي',
    'phone', '01000000000',
    'address_text', 'شارع الجمهورية ١'
  )) ->> 'status'),
  'pending', 'a customer can submit an application');

select throws_ok($q$
  select public.submit_restaurant_application(jsonb_build_object(
    'city_id', 'b1000000-0000-0000-0000-00000000000a',
    'restaurant_name_ar', 'مطعم مكرر',
    'phone', '01000000000',
    'address_text', 'شارع الجمهورية ١'
  ))
$q$, '23505', null, 'only one pending application per account');

select throws_ok($q$
  select public.submit_restaurant_application(jsonb_build_object(
    'city_id', 'b1000000-0000-0000-0000-00000000000a',
    'restaurant_name_ar', 'مطعم',
    'phone', 'abc',
    'address_text', 'شارع الجمهورية ١'
  ))
$q$, '22023', null, 'a malformed phone is rejected');

select id as app_id
from public.restaurant_applications
where applicant_id = 'c1000000-0000-0000-0000-000000000001' and status = 'pending'
\gset

select throws_ok(format($q$
  update public.restaurant_applications
     set status = 'approved', restaurant_id = 'f1000000-0000-0000-0000-000000000001'
   where id = %L
$q$, :'app_id'), '42501', null, 'the applicant cannot approve their own application');

with u as (
  update public.restaurant_applications
     set status = 'withdrawn', decided_at = now()
   where id = :'app_id' and applicant_id = 'c1000000-0000-0000-0000-000000000001'
  returning 1
)
select is((select count(*) from u), 1::bigint, 'the applicant can withdraw');

select is(
  (select public.submit_restaurant_application(jsonb_build_object(
    'city_id', 'b1000000-0000-0000-0000-00000000000a',
    'restaurant_name_ar', 'مطعم العميل',
    'phone', '01000000000',
    'address_text', 'شارع الجمهورية ١'
  )) ->> 'status'),
  'pending', 'a fresh application is allowed after withdrawal');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*) from public.restaurant_applications), 0::bigint,
  'another customer cannot see the application');
reset role;
set local request.jwt.claims = '';

select id as app_id
from public.restaurant_applications
where applicant_id = 'c1000000-0000-0000-0000-000000000001' and status = 'pending'
\gset

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';
select is((select count(*) from public.restaurant_applications), 0::bigint,
  'another city admin cannot see the application');
select throws_ok(format($q$ select public.admin_review_restaurant_application(%L, true) $q$, :'app_id'),
  '42501', null, 'another city admin cannot decide');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(format($q$ select public.admin_review_restaurant_application(%L, true) $q$, :'app_id'),
  '42501', null, 'a customer cannot decide');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';

select is((select count(*) from public.restaurant_applications where status = 'pending'), 1::bigint,
  'the city admin sees the pending application');

select is(
  (select public.admin_review_restaurant_application(:'app_id', true, 'مرحبًا بكم') ->> 'status'),
  'approved', 'the city admin approves the application');

select restaurant_id as new_restaurant
from public.restaurant_applications where id = :'app_id'
\gset

select is((select count(*) from public.restaurants where id = :'new_restaurant'), 1::bigint,
  'approval creates the restaurant');
select is((select is_accepting_orders from public.restaurants where id = :'new_restaurant'), false,
  'the new restaurant stays closed until onboarding');
select is((select role from public.restaurant_members
            where restaurant_id = :'new_restaurant'
              and user_id = 'c1000000-0000-0000-0000-000000000001'), 'owner',
  'the applicant becomes the owner');
select throws_ok(format($q$
  select public.admin_review_restaurant_application(%L, false, 'متأخر')
$q$, :'app_id'), '22023', null, 'a decided application is immutable');

with u as (
  update public.restaurant_applications set status = 'rejected' where id = :'app_id' returning 1
)
select is((select count(*) from u), 0::bigint,
  'a direct update cannot rewrite a decided application');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from public.restaurants where id = :'new_restaurant'), 1::bigint,
  'the new owner can read their restaurant');
reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
