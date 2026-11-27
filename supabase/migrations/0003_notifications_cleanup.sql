-- =====================================================================
-- 0003: Bổ sung quyền ghi thông báo cho admin + hàm hỗ trợ dọn file mồ côi
-- =====================================================================

-- Admin gửi thông báo kiểm duyệt cho người đăng
create policy notifications_admin_insert on public.notifications
  for insert to authenticated with check (public.is_admin());

-- Danh sách file trong bucket không còn bản ghi nào tham chiếu (chỉ service_role gọi)
create or replace function public.orphan_storage_objects(p_older_than interval default interval '24 hours')
returns table (bucket_id text, name text)
language sql stable security definer set search_path = public, storage as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.created_at < now() - p_older_than
    and (
      (o.bucket_id = 'documents' and not exists (select 1 from public.documents d where d.storage_path = o.name))
      or (o.bucket_id = 'videos' and not exists (
            select 1 from public.videos v where v.storage_path = o.name or v.subtitle_path = o.name))
      or (o.bucket_id = 'thumbnails' and not exists (
            select 1 from public.documents d where d.thumbnail_path = o.name
            union all select 1 from public.videos v where v.thumbnail_path = o.name))
    );
$$;
revoke execute on function public.orphan_storage_objects(interval) from public, anon, authenticated;
grant execute on function public.orphan_storage_objects(interval) to service_role;
