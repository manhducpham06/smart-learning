-- =====================================================================
-- 0008: Tài liệu chung do cộng đồng đóng góp, phân loại theo MÔN và KỲ THI
-- Mọi tài khoản đang hoạt động được đăng tài liệu; chỉ xóa được tài liệu của chính mình
-- (admin xóa/ẩn được tất cả).
-- =====================================================================

create table if not exists public.doc_categories (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('subject', 'exam')),
  name       text not null check (char_length(name) between 1 and 80),
  position   int not null default 0,
  created_at timestamptz not null default now(),
  unique (kind, name)
);
alter table public.doc_categories enable row level security;
create policy doccat_read  on public.doc_categories for select to authenticated using (true);
create policy doccat_admin on public.doc_categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Danh mục khởi tạo (admin có thể thêm/xóa trong Quản trị -> Tài liệu chung)
insert into public.doc_categories (kind, name, position) values
  ('exam', 'THPT', 1), ('exam', 'HSA', 2), ('exam', 'TSA', 3),
  ('subject', 'Toán', 1), ('subject', 'Vật lí', 2), ('subject', 'Hóa học', 3), ('subject', 'Sinh học', 4),
  ('subject', 'Ngữ văn', 5), ('subject', 'Tiếng Anh', 6), ('subject', 'Lịch sử', 7), ('subject', 'Địa lí', 8),
  ('subject', 'Tin học', 9), ('subject', 'Khác', 99)
on conflict (kind, name) do nothing;

alter table public.documents
  add column if not exists subject_id uuid references public.doc_categories(id) on delete set null,
  add column if not exists exam_id    uuid references public.doc_categories(id) on delete set null;
create index if not exists documents_subject_idx on public.documents(subject_id, created_at desc);
create index if not exists documents_exam_idx on public.documents(exam_id, created_at desc);

-- Hàm tìm kiếm mới (bỏ lọc theo lớp, thêm môn + kỳ thi)
drop function if exists public.search_documents(text, uuid, uuid, text, int, int);
create or replace function public.search_documents(
  p_query text default null, p_subject uuid default null, p_exam uuid default null,
  p_limit int default 12, p_offset int default 0
) returns table (
  id uuid, title text, description text, subject_name text, exam_name text, uploader_id uuid, uploader_name text,
  file_ext text, file_size bigint, page_count int, download_count int, created_at timestamptz, total_count bigint
) language plpgsql stable set search_path = public as $$
declare
  q text := nullif(trim(coalesce(p_query, '')), '');
  tsq tsquery;
begin
  if q is not null then
    select to_tsquery('simple', string_agg(w || ':*', ' & '))
    into tsq
    from unnest(regexp_split_to_array(public.immutable_unaccent(lower(regexp_replace(q, '[^[:alnum:][:space:]]', ' ', 'g'))), '\s+')) as w
    where w <> '';
  end if;
  return query
  select d.id, d.title, d.description, s.name, e.name, d.created_by, p.full_name,
         d.file_ext, d.file_size, d.page_count, d.download_count, d.created_at,
         count(*) over () as total_count
  from public.documents d
  left join public.doc_categories s on s.id = d.subject_id
  left join public.doc_categories e on e.id = d.exam_id
  left join public.profiles p on p.id = d.created_by
  where d.is_published
    and (p_subject is null or d.subject_id = p_subject)
    and (p_exam is null or d.exam_id = p_exam)
    and (tsq is null or d.search_vector @@ tsq)
  order by
    case when tsq is not null then ts_rank(d.search_vector, tsq) end desc nulls last,
    d.created_at desc
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end $$;

-- RLS: đăng và xóa tài liệu của chính mình
drop policy if exists documents_admin on public.documents;
create policy documents_admin  on public.documents for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy documents_insert on public.documents for insert to authenticated
  with check (created_by = auth.uid() and public.current_role_name() is not null
              and is_published and download_count = 0);
create policy documents_delete_own on public.documents for delete to authenticated
  using (created_by = auth.uid());
drop policy if exists documents_read on public.documents;
create policy documents_read on public.documents for select to authenticated
  using (is_published or public.is_admin() or created_by = auth.uid());

-- Storage: bucket documents cho phép mọi tài khoản hoạt động ghi vào thư mục của chính mình
drop policy if exists "documents_write" on storage.objects;
drop policy if exists "content_modify"  on storage.objects;
drop policy if exists "content_remove"  on storage.objects;

create policy "media_admin_write" on storage.objects for insert to authenticated
  with check (bucket_id in ('videos', 'lesson-files') and public.is_admin());
create policy "media_admin_modify" on storage.objects for update to authenticated
  using (bucket_id in ('videos', 'lesson-files') and public.is_admin());
create policy "media_admin_remove" on storage.objects for delete to authenticated
  using (bucket_id in ('videos', 'lesson-files') and public.is_admin());

create policy "docs_user_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.current_role_name() is not null
              and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "docs_user_modify" on storage.objects for update to authenticated
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "docs_user_remove" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

drop policy if exists "documents_read" on storage.objects;
create policy "documents_read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.documents d where d.storage_path = storage.objects.name and d.is_published)));
