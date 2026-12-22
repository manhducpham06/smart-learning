-- 0010: Đề thi theo chương chỉ dành cho admin và tài khoản đã duyệt
drop policy if exists documents_exam_member on public.documents;
create policy documents_exam_member on public.documents as restrictive for select to authenticated
  using (chapter is null or public.is_member());
drop policy if exists documents_exam_insert on public.documents;
create policy documents_exam_insert on public.documents as restrictive for insert to authenticated
  with check (chapter is null or public.is_member());
