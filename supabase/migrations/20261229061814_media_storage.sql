-- Files are served from public URLs; only signed-in people can add them,
-- and only inside a folder named after their own user id.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media',   'media',   true, 52428800, array['image/webp','image/jpeg','image/png','image/gif','video/mp4','video/webm','video/quicktime']),
  ('avatars', 'avatars', true, 2097152,  array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('media','avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "list own files" on storage.objects for select to authenticated
  using (bucket_id in ('media','avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "delete own files" on storage.objects for delete to authenticated
  using (bucket_id in ('media','avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
