-- Storage: public assets are world-readable, writes are membership-scoped.
begin;
\ir fixtures_rls.psql
select plan(9);

set local role anon;
select is((select count(*) from storage.objects where bucket_id = 'public-assets'), 1::bigint,
  'anonymous can read public assets');
select is((select count(*) from storage.objects where bucket_id = 'private-docs'), 0::bigint,
  'anonymous cannot read verification documents');
select throws_ok($q$
  insert into storage.objects (id, bucket_id, name)
  values ('51000000-0000-0000-0000-0000000000aa', 'public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/anon.webp')
$q$, '42501', null, 'anonymous cannot upload');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';
with u as (
  insert into storage.objects (id, bucket_id, name, owner, metadata)
  values ('51000000-0000-0000-0000-0000000000a1', 'public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/new.webp',
          'e1000000-0000-0000-0000-000000000001',
          '{"mimetype": "image/webp", "size": 20480}'::jsonb) returning 1
)
select is((select count(*) from u), 1::bigint, 'owner may upload into their own folder');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($q$
  insert into storage.objects (id, bucket_id, name)
  values ('51000000-0000-0000-0000-0000000000a2', 'public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/hijack.webp')
$q$, '42501', null, 'another restaurant cannot upload into this folder');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"e3000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($q$
  insert into storage.objects (id, bucket_id, name)
  values ('51000000-0000-0000-0000-0000000000a3', 'public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/staff.webp')
$q$, '42501', null, 'staff cannot upload');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}';
select is((select count(*) from storage.objects where bucket_id = 'private-docs'), 1::bigint,
  'city admin can read verification documents of their city');
select throws_ok($q$
  insert into storage.objects (id, bucket_id, name)
  values ('51000000-0000-0000-0000-0000000000a4', 'public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/admin.webp')
$q$, '42501', null, 'city admin cannot upload as a restaurant');
reset role;
set local request.jwt.claims = '';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*) from storage.objects where bucket_id = 'private-docs'), 0::bigint,
  'customer cannot read verification documents');
reset role;
set local request.jwt.claims = '';

select * from finish();
rollback;
