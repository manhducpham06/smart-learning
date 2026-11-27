-- =====================================================================
-- 0004: Nhiều chất lượng video, rate limit dùng chung qua database
-- =====================================================================

-- ---------- Các phiên bản chất lượng của video ----------
create table public.video_renditions (
  id           uuid primary key default gen_random_uuid(),
  video_id     uuid not null references public.videos(id) on delete cascade,
  label        text not null check (char_length(label) between 1 and 20),  -- ví dụ 360p, 720p, 1080p
  storage_path text not null unique,
  file_size    bigint not null check (file_size > 0),
  mime_type    text not null,
  height       int,
  created_at   timestamptz not null default now(),
  unique (video_id, label)
);
create index video_renditions_video_idx on public.video_renditions(video_id);
alter table public.video_renditions enable row level security;

create policy renditions_select on public.video_renditions for select to authenticated
  using (public.can_view_content('video', video_id));
create policy renditions_insert on public.video_renditions for insert to authenticated
  with check (public.owns_content('video', video_id));
create policy renditions_delete on public.video_renditions for delete to authenticated
  using (public.owns_content('video', video_id));

-- Cho phép đọc file của các phiên bản chất lượng (thay policy cũ)
drop policy if exists "videos_read" on storage.objects;
create policy "videos_read" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1 from public.videos v
      where (v.storage_path = storage.objects.name or v.subtitle_path = storage.objects.name
             or exists (select 1 from public.video_renditions r where r.video_id = v.id and r.storage_path = storage.objects.name))
        and public.can_view_content('video', v.id))
  ));

-- Hàm dọn file mồ côi: tính cả renditions
create or replace function public.orphan_storage_objects(p_older_than interval default interval '24 hours')
returns table (bucket_id text, name text)
language sql stable security definer set search_path = public, storage as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.created_at < now() - p_older_than
    and (
      (o.bucket_id = 'documents' and not exists (select 1 from public.documents d where d.storage_path = o.name))
      or (o.bucket_id = 'videos' and not exists (
            select 1 from public.videos v where v.storage_path = o.name or v.subtitle_path = o.name)
          and not exists (select 1 from public.video_renditions r where r.storage_path = o.name))
      or (o.bucket_id = 'thumbnails' and not exists (
            select 1 from public.documents d where d.thumbnail_path = o.name
            union all select 1 from public.videos v where v.thumbnail_path = o.name))
    );
$$;
revoke execute on function public.orphan_storage_objects(interval) from public, anon, authenticated;
grant execute on function public.orphan_storage_objects(interval) to service_role;

-- ---------- Rate limit dùng chung giữa mọi instance ----------
create table public.rate_limit_hits (
  key    text not null,
  hit_at timestamptz not null default now()
);
create index rate_limit_hits_key_idx on public.rate_limit_hits(key, hit_at);
alter table public.rate_limit_hits enable row level security;  -- không có policy: chỉ service_role truy cập

create or replace function public.check_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns table (ok boolean, retry_after int)
language plpgsql security definer set search_path = public as $$
declare
  n int; oldest timestamptz;
begin
  -- khóa theo key để hai request song song không cùng lọt qua
  perform pg_advisory_xact_lock(hashtext(p_key));
  delete from public.rate_limit_hits
    where key = p_key and hit_at < now() - make_interval(secs => p_window_seconds);
  select count(*), min(hit_at) into n, oldest from public.rate_limit_hits where key = p_key;
  if n >= p_limit then
    return query select false, greatest(1, ceil(extract(epoch from (oldest + make_interval(secs => p_window_seconds) - now())))::int);
  else
    insert into public.rate_limit_hits(key) values (p_key);
    return query select true, 0;
  end if;
end $$;
revoke execute on function public.check_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, int, int) to service_role;

-- Dọn bản ghi rate limit cũ (route cron gọi hằng ngày)
create or replace function public.purge_rate_limit_hits()
returns void language sql security definer set search_path = public as $$
  delete from public.rate_limit_hits where hit_at < now() - interval '1 day';
$$;
revoke execute on function public.purge_rate_limit_hits() from public, anon, authenticated;
grant execute on function public.purge_rate_limit_hits() to service_role;

-- ---------- Chia sẻ theo người dùng: tránh chia sẻ trùng ----------
create unique index if not exists share_permissions_unique_user
  on public.share_permissions(content_type, content_id, granted_to) where granted_to is not null;

-- Người được chia sẻ có thể tải xuống nếu can_download = true; kiểm tra trong route tải xuống bằng hàm này
create or replace function public.can_download_document(p_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.documents d
    where d.id = p_id and (
      d.owner_id = auth.uid() or public.is_admin()
      or (d.status = 'approved' and d.visibility = 'public')
      or exists (select 1 from public.share_permissions sp
                 where sp.content_type = 'document' and sp.content_id = d.id and sp.granted_to = auth.uid()
                   and sp.can_download and (sp.expires_at is null or sp.expires_at > now()))
    )
  );
$$;
grant execute on function public.can_download_document(uuid) to authenticated;
