-- 0011: Chỉ admin đăng đề thi; Tài liệu chung không lẫn đề thi
drop policy if exists documents_exam_member on public.documents;
create policy documents_exam_member on public.documents as restrictive for select to authenticated
  using (chapter is null or public.is_member());
drop policy if exists documents_exam_insert on public.documents;
create policy documents_exam_insert on public.documents as restrictive for insert to authenticated
  with check (chapter is null or public.is_admin());
do $$
declare f text;
begin
  select pg_get_functiondef('public.search_documents(text,uuid,uuid,int,int)'::regprocedure) into f;
  if position('d.chapter is null' in f) = 0 then
    execute replace(f, 'where d.is_published', 'where d.is_published and d.chapter is null');
  end if;
end $$;
