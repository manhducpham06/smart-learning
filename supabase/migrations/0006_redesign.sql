-- =====================================================================
-- SMART LEARNING LIBRARY - 0006: Thiết kế lại
-- Cấu trúc mới: Lớp -> Chương -> Bài giảng (video + tài liệu + bài tập + video chữa bài)
-- + Tài liệu chung. Học viên phải được admin DUYỆT mới xem được video.
--
-- CẢNH BÁO: file này XÓA các bảng nội dung của phiên bản cũ (tài liệu, video, danh mục, ...).
-- GIỮ NGUYÊN tài khoản (auth.users, profiles), rate_limit_hits và các hàm tiện ích.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Dọn phiên bản cũ
-- ---------------------------------------------------------------------
drop policy if exists "documents_upload" on storage.objects;
drop policy if exists "documents_read"   on storage.objects;
drop policy if exists "documents_modify" on storage.objects;
drop policy if exists "documents_remove" on storage.objects;
drop policy if exists "videos_upload"    on storage.objects;
drop policy if exists "videos_read"      on storage.objects;
drop policy if exists "videos_modify"    on storage.objects;
drop policy if exists "videos_remove"    on storage.objects;

drop table if exists
  public.video_renditions, public.notes, public.comments, public.ratings, public.reports,
  public.share_permissions, public.notifications, public.activity_logs, public.favorites,
  public.collection_items, public.collections, public.lesson_plan_items, public.lesson_plans,
  public.subject_follows, public.user_follows, public.document_progress, public.learning_sessions,
  public.video_progress, public.video_tags, public.document_tags, public.document_versions,
  public.videos, public.documents, public.category_suggestions, public.tags,
  public.topics, public.chapters, public.subjects, public.grades, public.education_levels
  cascade;

drop function if exists public.search_content(text, text, uuid, uuid, uuid, uuid, uuid, text, text, int, int) cascade;
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'search_content','search_suggestions','user_weekly_study','user_dashboard_stats',
      'user_subject_progress','admin_overview','admin_uploads_by_day','contributor_stats',
      'can_view_content','owns_content','increment_view','increment_download','log_activity',
      'refresh_rating_aggregate','guard_document_columns','guard_video_columns',
      'documents_search_update','videos_search_update','can_download_document',
      'orphan_storage_objects','is_contributor')
  loop
    execute 'drop function if exists ' || r.sig || ' cascade';
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2. Hồ sơ: bỏ contributor, thêm trạng thái duyệt
-- ---------------------------------------------------------------------
update public.profiles set role = 'student' where role = 'contributor';
delete from public.roles where name = 'contributor';
update public.roles set description = 'Học viên: tải tài liệu chung; xem video sau khi được duyệt' where name = 'student';

alter table public.profiles
  add column if not exists is_approved boolean not null default false,
  add column if not exists approved_at timestamptz,
  add column if not exists announcements_seen_at timestamptz not null default now();

update public.profiles set is_approved = true, approved_at = coalesce(approved_at, now()) where role = 'admin';

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_active and (role = 'admin' or is_approved) from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.protect_profile_privileged_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.is_approved is distinct from old.is_approved
      or new.approved_at is distinct from old.approved_at) then
    if auth.uid() is not null and not public.is_admin() then
      raise exception 'Không có quyền thay đổi vai trò, trạng thái hoặc duyệt tài khoản';
    end if;
  end if;
  if new.is_approved and not old.is_approved and new.approved_at is null then
    new.approved_at = now();
  end if;
  if not new.is_approved then
    new.approved_at = null;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3. Chương trình học
-- ---------------------------------------------------------------------
create table public.classes (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique check (char_length(name) between 1 and 120),
  description  text check (char_length(description) <= 1000),
  position     int not null default 0,
  is_published boolean not null default true,
  created_at   timestamptz not null default now()
);

create table public.chapters (
  id        uuid primary key default gen_random_uuid(),
  class_id  uuid not null references public.classes(id) on delete cascade,
  name      text not null check (char_length(name) between 1 and 200),
  position  int not null default 0,
  created_at timestamptz not null default now()
);
create index chapters_class_idx on public.chapters(class_id, position);

create table public.lessons (
  id           uuid primary key default gen_random_uuid(),
  chapter_id   uuid not null references public.chapters(id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 200),
  description  text check (char_length(description) <= 4000),
  lesson_date  date,
  position     int not null default 0,
  is_published boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index lessons_chapter_idx on public.lessons(chapter_id, position);
create trigger lessons_updated before update on public.lessons
  for each row execute function public.set_updated_at();

create table public.lesson_videos (
  id               uuid primary key default gen_random_uuid(),
  lesson_id        uuid not null references public.lessons(id) on delete cascade,
  kind             text not null default 'lecture' check (kind in ('lecture', 'solution')),
  title            text not null check (char_length(title) between 1 and 200),
  storage_path     text not null unique,
  file_name        text not null,
  mime_type        text not null,
  file_size        bigint not null check (file_size > 0),
  duration_seconds int check (duration_seconds >= 0),
  position         int not null default 0,
  created_at       timestamptz not null default now()
);
create index lesson_videos_lesson_idx on public.lesson_videos(lesson_id, kind, position);

create table public.lesson_files (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null references public.lessons(id) on delete cascade,
  kind         text not null default 'material' check (kind in ('material', 'homework')),
  title        text not null check (char_length(title) between 1 and 200),
  storage_path text not null unique,
  file_name    text not null,
  file_ext     text not null,
  mime_type    text not null,
  file_size    bigint not null check (file_size > 0),
  position     int not null default 0,
  created_at   timestamptz not null default now()
);
create index lesson_files_lesson_idx on public.lesson_files(lesson_id, kind, position);

-- Tài liệu chung (ai đã đăng nhập cũng xem/tải được)
create table public.documents (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(title) between 1 and 200),
  description    text check (char_length(description) <= 2000),
  class_id       uuid references public.classes(id) on delete set null,
  chapter_id     uuid references public.chapters(id) on delete set null,
  storage_path   text not null unique,
  file_name      text not null,
  file_ext       text not null,
  mime_type      text not null,
  file_size      bigint not null check (file_size > 0),
  page_count     int,
  extracted_text text,
  is_published   boolean not null default true,
  download_count int not null default 0,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  search_vector  tsvector
);
create index documents_class_idx on public.documents(class_id, created_at desc);
create index documents_search_idx on public.documents using gin(search_vector);
create trigger documents_updated before update on public.documents
  for each row execute function public.set_updated_at();

create or replace function public.documents_search_update()
returns trigger language plpgsql as $$
begin
  new.search_vector :=
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(new.title, ''))), 'A') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(new.description, ''))), 'B') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(left(new.extracted_text, 200000), ''))), 'C');
  return new;
end $$;
create trigger documents_search before insert or update of title, description, extracted_text on public.documents
  for each row execute function public.documents_search_update();

-- ---------------------------------------------------------------------
-- 4. Dữ liệu của học viên
-- ---------------------------------------------------------------------
create table public.video_progress (
  user_id          uuid not null references public.profiles(id) on delete cascade,
  video_id         uuid not null references public.lesson_videos(id) on delete cascade,
  lesson_id        uuid not null references public.lessons(id) on delete cascade,
  watched_seconds  int not null default 0,
  last_position    int not null default 0,
  percent_complete numeric(5,2) not null default 0,
  completed        boolean not null default false,
  last_watched_at  timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index video_progress_lesson_idx on public.video_progress(user_id, lesson_id);
create index video_progress_recent_idx on public.video_progress(user_id, last_watched_at desc);

create table public.lesson_marks (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  lesson_id    uuid not null references public.lessons(id) on delete cascade,
  completed    boolean not null default false,
  needs_review boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table public.learning_sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  lesson_id  uuid references public.lessons(id) on delete set null,
  seconds    int not null check (seconds between 1 and 3600),
  day        date not null default ((now() at time zone 'Asia/Ho_Chi_Minh')::date),
  created_at timestamptz not null default now()
);
create index learning_sessions_user_day_idx on public.learning_sessions(user_id, day);

create table public.notes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  lesson_id     uuid references public.lessons(id) on delete cascade,
  video_id      uuid references public.lesson_videos(id) on delete set null,
  body          text not null check (char_length(body) between 1 and 5000),
  timestamp_sec int check (timestamp_sec >= 0),
  created_at    timestamptz not null default now()
);
create index notes_user_idx on public.notes(user_id, created_at desc);
create index notes_lesson_idx on public.notes(user_id, lesson_id);

create table public.lesson_questions (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.lessons(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  parent_id  uuid references public.lesson_questions(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index lesson_questions_lesson_idx on public.lesson_questions(lesson_id, created_at);

create table public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(title) between 1 and 200),
  body       text not null check (char_length(body) between 1 and 5000),
  is_pinned  boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.countdowns (
  id        uuid primary key default gen_random_uuid(),
  label     text not null check (char_length(label) between 1 and 120),
  target_at timestamptz not null,
  position  int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.exam_sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 120),
  planned_seconds int not null check (planned_seconds > 0),
  used_seconds    int not null default 0 check (used_seconds >= 0),
  completed       boolean not null default false,
  created_at      timestamptz not null default now()
);
create index exam_sessions_user_idx on public.exam_sessions(user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 5. Hàm nghiệp vụ
-- ---------------------------------------------------------------------
create or replace function public.search_documents(
  p_query text default null, p_class uuid default null, p_chapter uuid default null,
  p_sort text default 'newest', p_limit int default 12, p_offset int default 0
) returns table (
  id uuid, title text, description text, class_id uuid, class_name text, chapter_name text,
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
  select d.id, d.title, d.description, d.class_id, c.name, ch.name,
         d.file_ext, d.file_size, d.page_count, d.download_count, d.created_at,
         count(*) over () as total_count
  from public.documents d
  left join public.classes c on c.id = d.class_id
  left join public.chapters ch on ch.id = d.chapter_id
  where d.is_published
    and (p_class is null or d.class_id = p_class)
    and (p_chapter is null or d.chapter_id = p_chapter)
    and (tsq is null or d.search_vector @@ tsq)
  order by
    case when p_sort = 'relevance' and tsq is not null then ts_rank(d.search_vector, tsq) end desc nulls last,
    case when p_sort = 'downloads' then d.download_count end desc nulls last,
    d.created_at desc
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end $$;

create or replace function public.increment_download(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.documents set download_count = download_count + 1 where id = p_id and is_published;
$$;

create or replace function public.user_weekly_study()
returns table (day date, seconds bigint)
language sql stable set search_path = public as $$
  select g.d::date as day, coalesce(sum(ls.seconds), 0)::bigint as seconds
  from generate_series(((now() at time zone 'Asia/Ho_Chi_Minh')::date) - 6, ((now() at time zone 'Asia/Ho_Chi_Minh')::date), interval '1 day') as g(d)
  left join public.learning_sessions ls on ls.day = g.d::date and ls.user_id = auth.uid()
  group by g.d order by g.d;
$$;

create or replace function public.user_dashboard_stats()
returns table (videos_watched bigint, total_seconds bigint, completed_lessons bigint, notes_count bigint)
language sql stable set search_path = public as $$
  select
    (select count(*) from public.video_progress where user_id = auth.uid() and watched_seconds > 0),
    (select coalesce(sum(seconds), 0) from public.learning_sessions where user_id = auth.uid()),
    (select count(*) from public.lesson_marks where user_id = auth.uid() and completed),
    (select count(*) from public.notes where user_id = auth.uid());
$$;

-- Tiến độ theo lớp: số bài đã công khai và số bài đã hoàn thành của người dùng hiện tại
create or replace function public.class_progress()
returns table (class_id uuid, total_lessons bigint, completed_lessons bigint)
language sql stable set search_path = public as $$
  select c.id,
         count(l.id) filter (where l.is_published),
         count(l.id) filter (where l.is_published and m.completed)
  from public.classes c
  left join public.chapters ch on ch.class_id = c.id
  left join public.lessons l on l.chapter_id = ch.id
  left join public.lesson_marks m on m.lesson_id = l.id and m.user_id = auth.uid()
  where c.is_published
  group by c.id;
$$;

create or replace function public.admin_overview()
returns table (
  total_users bigint, pending_users bigint, approved_users bigint,
  total_lessons bigint, published_lessons bigint, total_videos bigint,
  total_documents bigint, total_storage_bytes bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Không có quyền'; end if;
  return query select
    (select count(*) from public.profiles),
    (select count(*) from public.profiles where role = 'student' and is_active and not is_approved),
    (select count(*) from public.profiles where role = 'student' and is_approved),
    (select count(*) from public.lessons),
    (select count(*) from public.lessons where is_published),
    (select count(*) from public.lesson_videos),
    (select count(*) from public.documents),
    ((select coalesce(sum(file_size), 0) from public.lesson_videos)
     + (select coalesce(sum(file_size), 0) from public.lesson_files)
     + (select coalesce(sum(file_size), 0) from public.documents))::bigint;
end $$;

-- Sắp xếp lại: position = thứ tự phần tử trong mảng. Chỉ admin; bảng nằm trong danh sách cho phép.
create or replace function public.admin_reorder(p_table text, p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Không có quyền'; end if;
  if p_table not in ('classes', 'chapters', 'lessons', 'lesson_videos', 'lesson_files') then
    raise exception 'Bảng không hợp lệ';
  end if;
  execute format(
    'update public.%I t set position = s.ord::int from (select id, ord from unnest($1) with ordinality as u(id, ord)) s where t.id = s.id',
    p_table) using p_ids;
end $$;

-- Danh sách file không còn bản ghi tham chiếu (chỉ service_role gọi)
create or replace function public.orphan_storage_objects(p_older_than interval default interval '24 hours')
returns table (bucket_id text, name text)
language sql stable security definer set search_path = public, storage as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.created_at < now() - p_older_than
    and (
      (o.bucket_id = 'documents'    and not exists (select 1 from public.documents d where d.storage_path = o.name))
      or (o.bucket_id = 'videos'    and not exists (select 1 from public.lesson_videos v where v.storage_path = o.name))
      or (o.bucket_id = 'lesson-files' and not exists (select 1 from public.lesson_files f where f.storage_path = o.name))
    );
$$;
revoke execute on function public.orphan_storage_objects(interval) from public, anon, authenticated;
grant execute on function public.orphan_storage_objects(interval) to service_role;

revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_reorder(text, uuid[]) from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_reorder(text, uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- 6. RLS
-- ---------------------------------------------------------------------
alter table public.classes          enable row level security;
alter table public.chapters         enable row level security;
alter table public.lessons          enable row level security;
alter table public.lesson_videos    enable row level security;
alter table public.lesson_files     enable row level security;
alter table public.documents        enable row level security;
alter table public.video_progress   enable row level security;
alter table public.lesson_marks     enable row level security;
alter table public.learning_sessions enable row level security;
alter table public.notes            enable row level security;
alter table public.lesson_questions enable row level security;
alter table public.announcements    enable row level security;
alter table public.countdowns       enable row level security;
alter table public.exam_sessions    enable row level security;

-- Khung chương trình: mọi người đã đăng nhập thấy tên lớp/chương/bài (người chưa duyệt thấy bị khóa)
create policy classes_read  on public.classes  for select to authenticated using (is_published or public.is_admin());
create policy classes_admin on public.classes  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy chapters_read on public.chapters for select to authenticated
  using (public.is_admin() or exists (select 1 from public.classes c where c.id = class_id and c.is_published));
create policy chapters_admin on public.chapters for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy lessons_read  on public.lessons  for select to authenticated using (is_published or public.is_admin());
create policy lessons_admin on public.lessons  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Nội dung bài giảng: chỉ thành viên đã duyệt (hoặc admin)
create policy lvideos_read on public.lesson_videos for select to authenticated
  using (public.is_admin() or (public.is_member() and exists (select 1 from public.lessons l where l.id = lesson_id and l.is_published)));
create policy lvideos_admin on public.lesson_videos for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy lfiles_read on public.lesson_files for select to authenticated
  using (public.is_admin() or (public.is_member() and exists (select 1 from public.lessons l where l.id = lesson_id and l.is_published)));
create policy lfiles_admin on public.lesson_files for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Tài liệu chung: ai đã đăng nhập cũng xem và tải được
create policy documents_read  on public.documents for select to authenticated using (is_published or public.is_admin());
create policy documents_admin on public.documents for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Dữ liệu cá nhân
create policy vprogress_own on public.video_progress for all to authenticated
  using (user_id = auth.uid() and public.is_member()) with check (user_id = auth.uid() and public.is_member());
create policy lmarks_own on public.lesson_marks for all to authenticated
  using (user_id = auth.uid() and public.is_member()) with check (user_id = auth.uid() and public.is_member());
create policy sessions_select on public.learning_sessions for select to authenticated using (user_id = auth.uid());
create policy sessions_insert on public.learning_sessions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());
create policy notes_own on public.notes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy exam_own on public.exam_sessions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Hỏi đáp: thành viên đọc/viết, admin trả lời; chỉ sửa/xóa của mình (admin xóa được tất cả)
create policy questions_read on public.lesson_questions for select to authenticated using (public.is_member());
create policy questions_insert on public.lesson_questions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member());
create policy questions_delete on public.lesson_questions for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy announcements_read  on public.announcements for select to authenticated using (true);
create policy announcements_admin on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy countdowns_read  on public.countdowns for select to authenticated using (is_active or public.is_admin());
create policy countdowns_admin on public.countdowns for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- 7. Storage
--   documents    : tài liệu chung (đọc: mọi người đã đăng nhập, nếu đã công khai)
--   videos       : video bài giảng (đọc: thành viên đã duyệt)
--   lesson-files : tài liệu + bài tập của bài giảng (đọc: thành viên đã duyệt)
--   Ghi/xóa: chỉ admin. Đường dẫn: {admin_id}/{uuid}-{tên-file}
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('lesson-files', 'lesson-files', false, 52428800, array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'application/zip', 'application/x-zip-compressed',
    'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

update storage.buckets set allowed_mime_types = array['video/mp4', 'video/webm'] where id = 'videos';

create policy "documents_write"  on storage.objects for insert to authenticated
  with check (bucket_id in ('documents', 'videos', 'lesson-files') and public.is_admin());
create policy "content_modify"   on storage.objects for update to authenticated
  using (bucket_id in ('documents', 'videos', 'lesson-files') and public.is_admin());
create policy "content_remove"   on storage.objects for delete to authenticated
  using (bucket_id in ('documents', 'videos', 'lesson-files') and public.is_admin());

create policy "documents_read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (
    public.is_admin()
    or exists (select 1 from public.documents d where d.storage_path = storage.objects.name and d.is_published)));

create policy "videos_read" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (
    public.is_admin()
    or (public.is_member() and exists (
      select 1 from public.lesson_videos v join public.lessons l on l.id = v.lesson_id
      where v.storage_path = storage.objects.name and l.is_published))));

create policy "lesson_files_read" on storage.objects for select to authenticated
  using (bucket_id = 'lesson-files' and (
    public.is_admin()
    or (public.is_member() and exists (
      select 1 from public.lesson_files f join public.lessons l on l.id = f.lesson_id
      where f.storage_path = storage.objects.name and l.is_published))));
