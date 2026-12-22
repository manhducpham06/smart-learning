-- 0012: File đáp án cho đề thi
alter table public.documents
  add column if not exists answer_path text,
  add column if not exists answer_name text;

drop policy if exists documents_answer_insert on public.documents;
create policy documents_answer_insert on public.documents as restrictive for insert to authenticated
  with check (answer_path is null or public.is_admin());

drop policy if exists "documents_read" on storage.objects;
create policy "documents_read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.documents d
               where d.is_published and storage.objects.name in (d.storage_path, d.answer_path))));

-- Để chức năng dọn file không xóa nhầm đáp án
do $$
declare f text;
begin
  if to_regprocedure('public.orphan_storage_objects()') is null then return; end if;
  select pg_get_functiondef('public.orphan_storage_objects()'::regprocedure) into f;
  if position('d.answer_path' in f) = 0 then
    execute replace(f, 'd.storage_path = o.name', 'o.name in (d.storage_path, d.answer_path)');
  end if;
end $$;
