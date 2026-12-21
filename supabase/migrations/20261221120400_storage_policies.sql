-- P2 · Storage buckets and path-scoped policies (section 13.1).
-- Path contract: restaurants/{restaurant_id}/...

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('public-assets', 'public-assets', true, 5242880,
   array['image/jpeg', 'image/png', 'image/webp']),
  ('private-docs', 'private-docs', false, 10485760,
   array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Public brand/menu images: anyone may read, only restaurant managers may write.
create policy public_assets_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'public-assets');

create policy public_assets_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'public-assets'
    and (storage.foldername(name))[1] = 'restaurants'
    and app.is_restaurant_manager(app.try_uuid((storage.foldername(name))[2]))
  );

create policy public_assets_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'public-assets'
    and (storage.foldername(name))[1] = 'restaurants'
    and app.is_restaurant_manager(app.try_uuid((storage.foldername(name))[2]))
  )
  with check (
    bucket_id = 'public-assets'
    and (storage.foldername(name))[1] = 'restaurants'
    and app.is_restaurant_manager(app.try_uuid((storage.foldername(name))[2]))
  );

create policy public_assets_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'public-assets'
    and (storage.foldername(name))[1] = 'restaurants'
    and app.is_restaurant_manager(app.try_uuid((storage.foldername(name))[2]))
  );

-- Verification documents: read by administration, written by the restaurant.
create policy private_docs_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'private-docs'
    and (
      app.is_super_admin()
      or app.is_city_admin(app.restaurant_city(app.try_uuid((storage.foldername(name))[2])))
    )
  );

create policy private_docs_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'private-docs'
    and (storage.foldername(name))[1] = 'restaurants'
    and app.is_restaurant_manager(app.try_uuid((storage.foldername(name))[2]))
  );

create policy private_docs_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'private-docs'
    and (storage.foldername(name))[1] = 'restaurants'
    and app.is_restaurant_manager(app.try_uuid((storage.foldername(name))[2]))
  );
