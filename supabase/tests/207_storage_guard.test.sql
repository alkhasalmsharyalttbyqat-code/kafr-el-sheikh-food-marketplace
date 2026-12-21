-- P4: upload guard for public assets (path, declared type, size) plus RLS.
begin;
\ir fixtures_rls.psql
select plan(10);

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok($q$
  insert into storage.objects (bucket_id, name, owner, metadata)
  values ('public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/new-item.webp',
          'e1000000-0000-0000-0000-000000000001',
          '{"mimetype": "image/webp", "size": 40960}'::jsonb)
$q$, 'a manager can upload a webp asset');

select throws_ok($q$
  insert into storage.objects (bucket_id, name, metadata)
  values ('public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/logo.svg',
          '{"mimetype": "image/svg+xml", "size": 2048}'::jsonb)
$q$, '22023', null, 'svg is rejected');

select throws_ok($q$
  insert into storage.objects (bucket_id, name, metadata)
  values ('public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/photo.png',
          '{"mimetype": "image/jpeg", "size": 2048}'::jsonb)
$q$, '22023', null, 'the extension must match the declared type');

select throws_ok($q$
  insert into storage.objects (bucket_id, name, metadata)
  values ('public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/photo.webp',
          '{"mimetype": "image/webp", "size": 2048}'::jsonb)
$q$, '22023', null, 'the path must name a folder below the restaurant');

select throws_ok($q$
  insert into storage.objects (bucket_id, name, metadata)
  values ('public-assets',
          'uploads/photo.webp',
          '{"mimetype": "image/webp", "size": 2048}'::jsonb)
$q$, '42501', null, 'the storage policy rejects paths outside restaurants/');

select throws_ok($q$
  insert into storage.objects (bucket_id, name, metadata)
  values ('public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/huge.webp',
          '{"mimetype": "image/webp", "size": 6291456}'::jsonb)
$q$, '22023', null, 'files above 5 MB are rejected');

select throws_ok($q$
  insert into storage.objects (bucket_id, name, metadata)
  values ('public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/empty.webp',
          '{"mimetype": "image/webp", "size": 0}'::jsonb)
$q$, '22023', null, 'empty files are rejected');

set local request.jwt.claims = '{"sub":"e4000000-0000-0000-0000-000000000004","role":"authenticated"}';

select throws_ok($q$
  insert into storage.objects (bucket_id, name, metadata)
  values ('public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/intrusion.webp',
          '{"mimetype": "image/webp", "size": 4096}'::jsonb)
$q$, '42501', null, 'a manager of another restaurant is blocked by RLS');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok($q$
  insert into storage.objects (bucket_id, name, metadata)
  values ('public-assets',
          'restaurants/f1000000-0000-0000-0000-000000000001/menu/anon.webp',
          '{"mimetype": "image/webp", "size": 4096}'::jsonb)
$q$, '42501', null, 'anonymous visitors cannot upload');

set local role authenticated;
set local request.jwt.claims = '{"sub":"e1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok($q$
  insert into storage.objects (bucket_id, name, owner, metadata)
  values ('private-docs',
          'restaurants/f1000000-0000-0000-0000-000000000001/docs/tax.pdf',
          'e1000000-0000-0000-0000-000000000001',
          '{"mimetype": "application/pdf", "size": 102400}'::jsonb)
$q$, 'verification documents stay allowed in the private bucket');

select * from finish();
rollback;
