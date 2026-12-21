-- P3: restaurant invites are single-use, email-bound and expiring.
begin;
\ir fixtures_rls.psql
select plan(9);

insert into public.restaurant_invites (restaurant_id, email, role, token_hash, expires_at, created_by)
values (
  'f1000000-0000-0000-0000-000000000001', 'cust-b@example.test', 'staff',
  encode(extensions.digest('invite-token-0000000000000001', 'sha256'), 'hex'),
  now() + interval '1 day', 'e1000000-0000-0000-0000-000000000001'
);

insert into public.restaurant_invites (
  restaurant_id, email, role, token_hash, expires_at, created_by, created_at
) values (
  'f1000000-0000-0000-0000-000000000001', 'cust-a@example.test', 'manager',
  encode(extensions.digest('invite-token-0000000000000002', 'sha256'), 'hex'),
  now() - interval '1 hour', 'e1000000-0000-0000-0000-000000000001',
  now() - interval '2 days'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated"}';

select is((select public.accept_restaurant_invite('invite-token-0000000000000001') ->> 'role'),
  'staff', 'the invited user accepts and gets the invited role');
select is((select count(*) from public.restaurant_members
            where user_id = 'c2000000-0000-0000-0000-000000000002'
              and restaurant_id = 'f1000000-0000-0000-0000-000000000001'), 1::bigint,
  'the membership row exists');
select throws_ok($q$ select public.accept_restaurant_invite('invite-token-0000000000000001') $q$,
  '22023', null, 'an invite cannot be used twice');
select throws_ok($q$ select public.accept_restaurant_invite('unknown-token-00000000000099') $q$,
  '22023', null, 'an unknown token is rejected');

reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($q$ select public.accept_restaurant_invite('invite-token-0000000000000002') $q$,
  '22023', null, 'an expired invite is rejected');
reset role;
set local request.jwt.claims = '';

insert into public.restaurant_invites (restaurant_id, email, role, token_hash, expires_at, created_by)
values (
  'f1000000-0000-0000-0000-000000000001', 'cust-b@example.test', 'manager',
  encode(extensions.digest('invite-token-0000000000000003', 'sha256'), 'hex'),
  now() + interval '1 day', 'e1000000-0000-0000-0000-000000000001'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($q$ select public.accept_restaurant_invite('invite-token-0000000000000003') $q$,
  '42501', null, 'a token is bound to the invited email');
reset role;
set local request.jwt.claims = '';

set local role anon;
select throws_ok($q$ select public.accept_restaurant_invite('invite-token-0000000000000003') $q$,
  '42501', null, 'anonymous callers cannot accept invites');
reset role;

select is((select count(*) from public.restaurant_invites where accepted_at is not null), 1::bigint,
  'only the accepted invite is marked used');

select is((select count(*) from public.restaurant_members
            where user_id = 'c2000000-0000-0000-0000-000000000002'), 1::bigint,
  'the invited user holds exactly one membership');

select * from finish();
rollback;
