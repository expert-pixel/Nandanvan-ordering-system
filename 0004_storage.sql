-- 0004: image storage (logo + dish photos). Public to view, only that restaurant's admin may upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('restaurant-assets', 'restaurant-assets', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists assets_admin_insert on storage.objects;
drop policy if exists assets_admin_update on storage.objects;
drop policy if exists assets_admin_delete on storage.objects;
drop policy if exists assets_admin_select on storage.objects;

-- files must live in a folder named after the admin's own restaurant id: <restaurant_id>/file.jpg
create policy assets_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'restaurant-assets' and (storage.foldername(name))[1] = public.current_restaurant_id()::text);
create policy assets_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'restaurant-assets' and (storage.foldername(name))[1] = public.current_restaurant_id()::text
              and public.is_admin(public.current_restaurant_id()));
create policy assets_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'restaurant-assets' and (storage.foldername(name))[1] = public.current_restaurant_id()::text
         and public.is_admin(public.current_restaurant_id()));
create policy assets_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'restaurant-assets' and (storage.foldername(name))[1] = public.current_restaurant_id()::text
         and public.is_admin(public.current_restaurant_id()));
