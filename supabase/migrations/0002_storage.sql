-- Private storage bucket for dependent photos. NEVER public. Photos are only
-- ever viewed by the owning guardian via signed URLs from the server.

insert into storage.buckets (id, name, public)
  values ('dependent-photos', 'dependent-photos', false)
  on conflict (id) do nothing;

-- Object path convention: <guardian_id>/<dependent_id>/<filename>
-- A guardian may only touch objects under their own id prefix.
create policy "guardian reads own photos"
  on storage.objects for select
  using (
    bucket_id = 'dependent-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "guardian writes own photos"
  on storage.objects for insert
  with check (
    bucket_id = 'dependent-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "guardian deletes own photos"
  on storage.objects for delete
  using (
    bucket_id = 'dependent-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
