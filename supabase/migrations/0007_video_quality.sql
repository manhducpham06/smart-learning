-- =====================================================================
-- 0007: Nhiều chất lượng hình ảnh cho mỗi video (360p, 480p, 720p, 1080p)
-- File gốc của lesson_videos là bản chất lượng cao nhất; mỗi bản thấp hơn là một dòng ở đây.
-- =====================================================================
create table if not exists public.lesson_video_renditions (
  id           uuid primary key default gen_random_uuid(),
  video_id     uuid not null references public.lesson_videos(id) on delete cascade,
  label        text not null check (label in ('240p', '360p', '480p', '720p', '1080p')),
  storage_path text not null unique,
  file_name    text not null,
  mime_type    text not null,
  file_size    bigint not null check (file_size > 0),
  created_at   timestamptz not null default now(),
  unique (video_id, label)
);
create index if not exists lesson_video_renditions_video_idx on public.lesson_video_renditions(video_id);
alter table public.lesson_video_renditions enable row level security;

create policy renditions_read on public.lesson_video_renditions for select to authenticated
  using (public.is_admin() or (public.is_member() and exists (
    select 1 from public.lesson_videos v join public.lessons l on l.id = v.lesson_id
    where v.id = video_id and l.is_published)));
create policy renditions_admin on public.lesson_video_renditions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "videos_read" on storage.objects;
create policy "videos_read" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (
    public.is_admin()
    or (public.is_member() and (
      exists (select 1 from public.lesson_videos v join public.lessons l on l.id = v.lesson_id
              where v.storage_path = storage.objects.name and l.is_published)
      or exists (select 1 from public.lesson_video_renditions r
                 join public.lesson_videos v on v.id = r.video_id
                 join public.lessons l on l.id = v.lesson_id
                 where r.storage_path = storage.objects.name and l.is_published)))));

create or replace function public.orphan_storage_objects(p_older_than interval default interval '24 hours')
returns table (bucket_id text, name text)
language sql stable security definer set search_path = public, storage as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.created_at < now() - p_older_than
    and (
      (o.bucket_id = 'documents' and not exists (select 1 from public.documents d where d.storage_path = o.name))
      or (o.bucket_id = 'videos' and not exists (select 1 from public.lesson_videos v where v.storage_path = o.name)
                                 and not exists (select 1 from public.lesson_video_renditions r where r.storage_path = o.name))
      or (o.bucket_id = 'lesson-files' and not exists (select 1 from public.lesson_files f where f.storage_path = o.name))
    );
$$;
revoke execute on function public.orphan_storage_objects(interval) from public, anon, authenticated;
grant execute on function public.orphan_storage_objects(interval) to service_role;
