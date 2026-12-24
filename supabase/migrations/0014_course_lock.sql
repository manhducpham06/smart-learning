-- 0014: Khóa khóa học. Học viên phải gửi yêu cầu và được admin duyệt mới xem được nội dung.
alter table public.classes add column if not exists is_locked boolean not null default false;

create table if not exists public.class_access (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  decided_at   timestamptz,
  unique (class_id, user_id)
);
create index if not exists class_access_status_idx on public.class_access(status, requested_at);
alter table public.class_access enable row level security;

drop policy if exists class_access_read on public.class_access;
create policy class_access_read on public.class_access for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists class_access_admin on public.class_access;
create policy class_access_admin on public.class_access for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Người dùng có được xem nội dung của khóa học này không
create or replace function public.has_class_access(p_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin()
    or not exists (select 1 from public.classes c where c.id = p_class_id and c.is_locked)
    or exists (select 1 from public.class_access a
               where a.class_id = p_class_id and a.user_id = auth.uid() and a.status = 'approved');
$$;

create or replace function public.can_open_lesson(p_lesson_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select public.has_class_access(ch.class_id)
                   from public.lessons l join public.chapters ch on ch.id = l.chapter_id
                   where l.id = p_lesson_id), false);
$$;

-- Học viên gửi (hoặc gửi lại) yêu cầu mở khóa
create or replace function public.request_class_access(p_class_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if auth.uid() is null or not public.is_member() then
    raise exception 'Tài khoản chưa được duyệt';
  end if;
  if not exists (select 1 from public.classes where id = p_class_id and is_published and is_locked) then
    raise exception 'Khóa học này không cần mở khóa';
  end if;
  select status into st from public.class_access where class_id = p_class_id and user_id = auth.uid();
  if st in ('approved', 'pending') then return st; end if;
  insert into public.class_access (class_id, user_id, status) values (p_class_id, auth.uid(), 'pending')
  on conflict (class_id, user_id) do update set status = 'pending', requested_at = now(), decided_at = null;
  return 'pending';
end $$;

revoke execute on function public.has_class_access(uuid), public.can_open_lesson(uuid), public.request_class_access(uuid) from public, anon;
grant execute on function public.has_class_access(uuid), public.can_open_lesson(uuid), public.request_class_access(uuid) to authenticated;

-- Chặn nội dung bài giảng của khóa học bị khóa ở phía database
drop policy if exists lvideos_read on public.lesson_videos;
create policy lvideos_read on public.lesson_videos for select to authenticated
  using (public.is_admin() or (public.is_member() and public.can_open_lesson(lesson_id)
         and exists (select 1 from public.lessons l where l.id = lesson_id and l.is_published)));

drop policy if exists lfiles_read on public.lesson_files;
create policy lfiles_read on public.lesson_files for select to authenticated
  using (public.is_admin() or (public.is_member() and public.can_open_lesson(lesson_id)
         and exists (select 1 from public.lessons l where l.id = lesson_id and l.is_published)));

drop policy if exists renditions_read on public.lesson_video_renditions;
create policy renditions_read on public.lesson_video_renditions for select to authenticated
  using (public.is_admin() or (public.is_member() and exists (
    select 1 from public.lesson_videos v join public.lessons l on l.id = v.lesson_id
    where v.id = video_id and l.is_published and public.can_open_lesson(l.id))));

drop policy if exists "videos_read" on storage.objects;
create policy "videos_read" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (
    public.is_admin()
    or (public.is_member() and (
      exists (select 1 from public.lesson_videos v join public.lessons l on l.id = v.lesson_id
              where v.storage_path = storage.objects.name and l.is_published and public.can_open_lesson(l.id))
      or exists (select 1 from public.lesson_video_renditions r
                 join public.lesson_videos v on v.id = r.video_id
                 join public.lessons l on l.id = v.lesson_id
                 where r.storage_path = storage.objects.name and l.is_published and public.can_open_lesson(l.id))))));

drop policy if exists "lesson_files_read" on storage.objects;
create policy "lesson_files_read" on storage.objects for select to authenticated
  using (bucket_id = 'lesson-files' and (
    public.is_admin()
    or (public.is_member() and exists (
      select 1 from public.lesson_files f join public.lessons l on l.id = f.lesson_id
      where f.storage_path = storage.objects.name and l.is_published and public.can_open_lesson(l.id)))));

-- Hỏi đáp của bài giảng cũng chỉ mở cho người được xem khóa học
drop policy if exists questions_read on public.lesson_questions;
create policy questions_read on public.lesson_questions for select to authenticated
  using (public.is_admin() or (public.is_member() and public.can_open_lesson(lesson_id)));
drop policy if exists questions_insert on public.lesson_questions;
create policy questions_insert on public.lesson_questions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member() and public.can_open_lesson(lesson_id));
