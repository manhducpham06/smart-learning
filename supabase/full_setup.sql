-- SMART LEARNING: thiết lập đầy đủ cho DỰ ÁN SUPABASE MỚI (gộp 0001 -> 0008). Dán toàn bộ vào SQL Editor và Run.

-- >>>>> supabase/migrations/0001_schema.sql
-- =====================================================================
-- SMART LEARNING LIBRARY - 0001: Schema
-- Chạy trong Supabase SQL Editor hoặc qua `supabase db push`.
-- Không chứa dữ liệu mẫu. Seed development nằm ở supabase/seed/dev_seed.sql
-- =====================================================================

create extension if not exists "pgcrypto";
create extension if not exists "unaccent";
create extension if not exists "pg_trgm";

-- ---------------------------------------------------------------------
-- Hàm tiện ích
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- unaccent không IMMUTABLE nên cần wrapper để dùng trong index/trigger
create or replace function public.immutable_unaccent(text)
returns text language sql immutable parallel safe as $$
  select public.unaccent('public.unaccent', $1)
$$;

-- ---------------------------------------------------------------------
-- roles: bảng tra cứu vai trò
-- ---------------------------------------------------------------------
create table public.roles (
  name        text primary key,
  description text not null
);
insert into public.roles (name, description) values
  ('admin',       'Quản trị toàn hệ thống'),
  ('contributor', 'Người đóng góp: tải tài liệu, đăng video'),
  ('student',     'Người học');

-- ---------------------------------------------------------------------
-- profiles: mở rộng auth.users (bảng "users" do Supabase Auth quản lý)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 1 and 120),
  avatar_url  text,
  bio         text check (char_length(bio) <= 500),
  role        text not null default 'student' references public.roles(name),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_role_idx on public.profiles(role);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Hàm kiểm tra vai trò (security definer để tránh đệ quy RLS)
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() = 'admin', false)
$$;

create or replace function public.is_contributor()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() in ('admin', 'contributor'), false)
$$;

-- Tạo profile tự động khi đăng ký. Vai trò luôn là 'student',
-- không đọc từ metadata do người dùng gửi lên (chống leo thang quyền).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1))
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Chặn người dùng tự đổi role / is_active (chỉ admin hoặc service_role)
create or replace function public.protect_profile_privileged_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    if auth.uid() is not null and not public.is_admin() then
      raise exception 'Không có quyền thay đổi vai trò hoặc trạng thái tài khoản';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- ---------------------------------------------------------------------
-- Phân loại: Cấp học -> Lớp -> Môn -> Chương -> Chủ đề
-- ---------------------------------------------------------------------
create table public.education_levels (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  position   int  not null default 0,
  created_at timestamptz not null default now()
);

create table public.grades (
  id         uuid primary key default gen_random_uuid(),
  level_id   uuid not null references public.education_levels(id) on delete restrict,
  name       text not null,
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  unique (level_id, name)
);
create index grades_level_idx on public.grades(level_id);

create table public.subjects (
  id          uuid primary key default gen_random_uuid(),
  grade_id    uuid not null references public.grades(id) on delete restrict,
  name        text not null,
  slug        text not null,
  description text,
  position    int  not null default 0,
  created_at  timestamptz not null default now(),
  unique (grade_id, name),
  unique (grade_id, slug)
);
create index subjects_grade_idx on public.subjects(grade_id);

create table public.chapters (
  id         uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  name       text not null,
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  unique (subject_id, name)
);
create index chapters_subject_idx on public.chapters(subject_id);

create table public.topics (
  id         uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  name       text not null,
  position   int  not null default 0,
  created_at timestamptz not null default now(),
  unique (chapter_id, name)
);
create index topics_chapter_idx on public.topics(chapter_id);

-- Đề xuất danh mục từ contributor, admin duyệt
create table public.category_suggestions (
  id          uuid primary key default gen_random_uuid(),
  suggested_by uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('subject','chapter','topic')),
  parent_id   uuid,
  name        text not null check (char_length(name) between 1 and 160),
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at  timestamptz not null default now()
);
create index category_suggestions_status_idx on public.category_suggestions(status);

-- ---------------------------------------------------------------------
-- tags
-- ---------------------------------------------------------------------
create table public.tags (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  slug       text not null unique,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- documents
-- ---------------------------------------------------------------------
create table public.documents (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles(id) on delete cascade,
  title          text not null check (char_length(title) between 1 and 200),
  description    text check (char_length(description) <= 5000),
  subject_id     uuid references public.subjects(id) on delete set null,
  chapter_id     uuid references public.chapters(id) on delete set null,
  topic_id       uuid references public.topics(id) on delete set null,
  storage_path   text not null unique,
  thumbnail_path text,
  file_name      text not null,
  file_ext       text not null,
  mime_type      text not null,
  file_size      bigint not null check (file_size > 0),
  page_count     int,
  extracted_text text,
  visibility     text not null default 'public' check (visibility in ('public','private')),
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  view_count     bigint not null default 0,
  download_count bigint not null default 0,
  rating_avg     numeric(3,2) not null default 0,
  rating_count   int not null default 0,
  search_vector  tsvector,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index documents_owner_idx   on public.documents(owner_id);
create index documents_subject_idx on public.documents(subject_id);
create index documents_chapter_idx on public.documents(chapter_id);
create index documents_topic_idx   on public.documents(topic_id);
create index documents_status_idx  on public.documents(status, visibility, created_at desc);
create index documents_ext_idx     on public.documents(file_ext);
create index documents_views_idx   on public.documents(view_count desc);
create index documents_search_idx  on public.documents using gin(search_vector);
create index documents_title_trgm  on public.documents using gin (public.immutable_unaccent(lower(title)) gin_trgm_ops);
create trigger documents_updated before update on public.documents
  for each row execute function public.set_updated_at();

create table public.document_versions (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents(id) on delete cascade,
  version_no   int  not null,
  storage_path text not null,
  file_size    bigint not null,
  note         text,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (document_id, version_no)
);
create index document_versions_doc_idx on public.document_versions(document_id);

create table public.document_tags (
  document_id uuid not null references public.documents(id) on delete cascade,
  tag_id      uuid not null references public.tags(id) on delete cascade,
  primary key (document_id, tag_id)
);
create index document_tags_tag_idx on public.document_tags(tag_id);

-- ---------------------------------------------------------------------
-- videos
-- ---------------------------------------------------------------------
create table public.videos (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles(id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 200),
  description      text check (char_length(description) <= 5000),
  instructor       text,
  subject_id       uuid references public.subjects(id) on delete set null,
  chapter_id       uuid references public.chapters(id) on delete set null,
  topic_id         uuid references public.topics(id) on delete set null,
  storage_path     text not null unique,
  thumbnail_path   text,
  subtitle_path    text,
  file_name        text not null,
  mime_type        text not null,
  file_size        bigint not null check (file_size > 0),
  duration_seconds int check (duration_seconds is null or duration_seconds >= 0),
  visibility       text not null default 'public' check (visibility in ('public','private')),
  status           text not null default 'pending' check (status in ('pending','approved','rejected')),
  view_count       bigint not null default 0,
  rating_avg       numeric(3,2) not null default 0,
  rating_count     int not null default 0,
  search_vector    tsvector,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index videos_owner_idx   on public.videos(owner_id);
create index videos_subject_idx on public.videos(subject_id);
create index videos_chapter_idx on public.videos(chapter_id);
create index videos_topic_idx   on public.videos(topic_id);
create index videos_status_idx  on public.videos(status, visibility, created_at desc);
create index videos_search_idx  on public.videos using gin(search_vector);
create trigger videos_updated before update on public.videos
  for each row execute function public.set_updated_at();

create table public.video_tags (
  video_id uuid not null references public.videos(id) on delete cascade,
  tag_id   uuid not null references public.tags(id) on delete cascade,
  primary key (video_id, tag_id)
);
create index video_tags_tag_idx on public.video_tags(tag_id);

create table public.video_progress (
  user_id          uuid not null references public.profiles(id) on delete cascade,
  video_id         uuid not null references public.videos(id) on delete cascade,
  watched_seconds  int  not null default 0 check (watched_seconds >= 0),
  last_position    numeric(10,2) not null default 0 check (last_position >= 0),
  percent_complete numeric(5,2) not null default 0 check (percent_complete between 0 and 100),
  completed        boolean not null default false,
  needs_review     boolean not null default false,
  last_watched_at  timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index video_progress_user_idx on public.video_progress(user_id, last_watched_at desc);

-- Tiến độ đọc tài liệu: đánh dấu đã học / cần xem lại
create table public.document_progress (
  user_id         uuid not null references public.profiles(id) on delete cascade,
  document_id     uuid not null references public.documents(id) on delete cascade,
  last_page       int not null default 1 check (last_page >= 1),
  completed       boolean not null default false,
  needs_review    boolean not null default false,
  last_opened_at  timestamptz not null default now(),
  primary key (user_id, document_id)
);
create index document_progress_user_idx on public.document_progress(user_id, last_opened_at desc);

-- Phiên học: dùng để tính số giờ học theo ngày/tuần (ghi từ client theo nhịp heartbeat thực)
create table public.learning_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  content_type text not null check (content_type in ('document','video')),
  content_id   uuid not null,
  subject_id   uuid references public.subjects(id) on delete set null,
  seconds      int  not null check (seconds between 1 and 3600),
  day          date not null default current_date,
  created_at   timestamptz not null default now()
);
create index learning_sessions_user_day_idx on public.learning_sessions(user_id, day);

-- ---------------------------------------------------------------------
-- Cá nhân hóa
-- ---------------------------------------------------------------------
create table public.favorites (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  content_type text not null check (content_type in ('document','video')),
  content_id   uuid not null,
  created_at   timestamptz not null default now(),
  primary key (user_id, content_type, content_id)
);

create table public.collections (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  parent_id   uuid references public.collections(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  description text,
  is_pinned   boolean not null default false,
  is_shared   boolean not null default false,
  share_token uuid unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index collections_owner_idx  on public.collections(owner_id);
create index collections_parent_idx on public.collections(parent_id);
create trigger collections_updated before update on public.collections
  for each row execute function public.set_updated_at();

create table public.collection_items (
  id            uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  content_type  text not null check (content_type in ('document','video')),
  content_id    uuid not null,
  is_pinned     boolean not null default false,
  position      int not null default 0,
  added_at      timestamptz not null default now(),
  unique (collection_id, content_type, content_id)
);
create index collection_items_collection_idx on public.collection_items(collection_id);

create table public.notes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  content_type  text not null check (content_type in ('document','video')),
  content_id    uuid not null,
  body          text not null check (char_length(body) between 1 and 5000),
  timestamp_sec numeric(10,2) check (timestamp_sec is null or timestamp_sec >= 0),
  page_number   int check (page_number is null or page_number >= 1),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index notes_user_content_idx on public.notes(user_id, content_type, content_id);
create trigger notes_updated before update on public.notes
  for each row execute function public.set_updated_at();

-- Danh sách bài học do người dùng tự tạo
create table public.lesson_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  created_at  timestamptz not null default now()
);
create index lesson_plans_user_idx on public.lesson_plans(user_id);

create table public.lesson_plan_items (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null references public.lesson_plans(id) on delete cascade,
  content_type text not null check (content_type in ('document','video')),
  content_id   uuid not null,
  position     int not null default 0,
  done         boolean not null default false,
  unique (plan_id, content_type, content_id)
);
create index lesson_plan_items_plan_idx on public.lesson_plan_items(plan_id);

create table public.subject_follows (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, subject_id)
);

create table public.user_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index user_follows_followee_idx on public.user_follows(followee_id);

-- ---------------------------------------------------------------------
-- Cộng đồng
-- ---------------------------------------------------------------------
create table public.comments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  content_type text not null check (content_type in ('document','video')),
  content_id   uuid not null,
  parent_id    uuid references public.comments(id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 2000),
  is_hidden    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index comments_content_idx on public.comments(content_type, content_id, created_at desc);
create trigger comments_updated before update on public.comments
  for each row execute function public.set_updated_at();

create table public.ratings (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  content_type text not null check (content_type in ('document','video')),
  content_id   uuid not null,
  score        smallint not null check (score between 1 and 5),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, content_type, content_id)
);
create index ratings_content_idx on public.ratings(content_type, content_id);

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references public.profiles(id) on delete cascade,
  content_type text not null check (content_type in ('document','video','comment')),
  content_id   uuid not null,
  reason       text not null check (char_length(reason) between 3 and 1000),
  status       text not null default 'open' check (status in ('open','resolved','dismissed')),
  handled_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (reporter_id, content_type, content_id)
);
create index reports_status_idx on public.reports(status, created_at desc);

create table public.share_permissions (
  id            uuid primary key default gen_random_uuid(),
  content_type  text not null check (content_type in ('document','video')),
  content_id    uuid not null,
  granted_by    uuid not null references public.profiles(id) on delete cascade,
  granted_to    uuid references public.profiles(id) on delete cascade,
  share_token   uuid unique default gen_random_uuid(),
  can_download  boolean not null default false,
  expires_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index share_permissions_content_idx on public.share_permissions(content_type, content_id);
create index share_permissions_to_idx on public.share_permissions(granted_to);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text,
  link       text,
  is_read    boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, is_read, created_at desc);

create table public.activity_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references public.profiles(id) on delete set null,
  action       text not null,
  content_type text,
  content_id   uuid,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index activity_logs_user_idx   on public.activity_logs(user_id, created_at desc);
create index activity_logs_action_idx on public.activity_logs(action, created_at desc);

-- ---------------------------------------------------------------------
-- Tìm kiếm: cập nhật search_vector (không dấu, hỗ trợ tiếng Việt)
-- ---------------------------------------------------------------------
create or replace function public.documents_search_update()
returns trigger language plpgsql as $$
declare
  subj text; chap text; top text; owner_name text; tag_text text;
begin
  select name into subj from public.subjects where id = new.subject_id;
  select name into chap from public.chapters where id = new.chapter_id;
  select name into top  from public.topics   where id = new.topic_id;
  select full_name into owner_name from public.profiles where id = new.owner_id;
  new.search_vector :=
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(new.title,''))), 'A') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(subj,'') || ' ' || coalesce(chap,'') || ' ' || coalesce(top,''))), 'B') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(new.description,'') || ' ' || coalesce(owner_name,''))), 'C') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(left(coalesce(new.extracted_text,''), 200000))), 'D');
  return new;
end $$;

create trigger documents_search_trg before insert or update on public.documents
  for each row execute function public.documents_search_update();

create or replace function public.videos_search_update()
returns trigger language plpgsql as $$
declare
  subj text; chap text; top text; owner_name text;
begin
  select name into subj from public.subjects where id = new.subject_id;
  select name into chap from public.chapters where id = new.chapter_id;
  select name into top  from public.topics   where id = new.topic_id;
  select full_name into owner_name from public.profiles where id = new.owner_id;
  new.search_vector :=
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(new.title,''))), 'A') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(subj,'') || ' ' || coalesce(chap,'') || ' ' || coalesce(top,'') || ' ' || coalesce(new.instructor,''))), 'B') ||
    setweight(to_tsvector('simple', public.immutable_unaccent(coalesce(new.description,'') || ' ' || coalesce(owner_name,''))), 'C');
  return new;
end $$;

create trigger videos_search_trg before insert or update on public.videos
  for each row execute function public.videos_search_update();

-- >>>>> supabase/migrations/0002_security_functions_rls.sql
-- =====================================================================
-- SMART LEARNING LIBRARY - 0002: Hàm nghiệp vụ, RLS, Storage
-- Chạy SAU 0001_schema.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- Kiểm tra quyền xem / sở hữu nội dung (security definer, tránh đệ quy RLS)
-- ---------------------------------------------------------------------
create or replace function public.can_view_content(p_type text, p_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare ok boolean := false;
begin
  if p_type = 'document' then
    select exists (
      select 1 from public.documents d
      where d.id = p_id and (
        (d.status = 'approved' and d.visibility = 'public')
        or d.owner_id = auth.uid()
        or public.is_admin()
        or exists (
          select 1 from public.share_permissions sp
          where sp.content_type = 'document' and sp.content_id = d.id
            and sp.granted_to = auth.uid()
            and (sp.expires_at is null or sp.expires_at > now())
        )
      )
    ) into ok;
  elsif p_type = 'video' then
    select exists (
      select 1 from public.videos v
      where v.id = p_id and (
        (v.status = 'approved' and v.visibility = 'public')
        or v.owner_id = auth.uid()
        or public.is_admin()
        or exists (
          select 1 from public.share_permissions sp
          where sp.content_type = 'video' and sp.content_id = v.id
            and sp.granted_to = auth.uid()
            and (sp.expires_at is null or sp.expires_at > now())
        )
      )
    ) into ok;
  end if;
  return coalesce(ok, false);
end $$;

create or replace function public.owns_content(p_type text, p_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare ok boolean := false;
begin
  if p_type = 'document' then
    select exists (select 1 from public.documents where id = p_id and (owner_id = auth.uid() or public.is_admin())) into ok;
  elsif p_type = 'video' then
    select exists (select 1 from public.videos where id = p_id and (owner_id = auth.uid() or public.is_admin())) into ok;
  end if;
  return coalesce(ok, false);
end $$;

-- ---------------------------------------------------------------------
-- Guard: contributor không được tự duyệt bài, tự sửa bộ đếm
-- Cờ app.bypass_guard chỉ được bật bên trong các hàm security definer bên dưới.
-- ---------------------------------------------------------------------
create or replace function public.guard_document_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.bypass_guard', true) = '1' then return new; end if;
  if auth.uid() is null or public.is_admin() then return new; end if;  -- service_role hoặc admin
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.view_count := 0; new.download_count := 0; new.rating_avg := 0; new.rating_count := 0;
  else
    new.status := old.status;
    new.owner_id := old.owner_id;
    new.view_count := old.view_count; new.download_count := old.download_count;
    new.rating_avg := old.rating_avg; new.rating_count := old.rating_count;
    -- sửa file/nội dung chính của bài đã duyệt thì phải duyệt lại
    if new.storage_path is distinct from old.storage_path then new.status := 'pending'; end if;
  end if;
  return new;
end $$;

create trigger documents_guard before insert or update on public.documents
  for each row execute function public.guard_document_columns();

create or replace function public.guard_video_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.bypass_guard', true) = '1' then return new; end if;
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.view_count := 0; new.rating_avg := 0; new.rating_count := 0;
  else
    new.status := old.status;
    new.owner_id := old.owner_id;
    new.view_count := old.view_count;
    new.rating_avg := old.rating_avg; new.rating_count := old.rating_count;
    if new.storage_path is distinct from old.storage_path then new.status := 'pending'; end if;
  end if;
  return new;
end $$;

create trigger videos_guard before insert or update on public.videos
  for each row execute function public.guard_video_columns();

-- ---------------------------------------------------------------------
-- RPC: bộ đếm lượt xem / tải THẬT (mỗi lần gọi là một lượt, có kiểm tra quyền)
-- ---------------------------------------------------------------------
create or replace function public.increment_view(p_type text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_view_content(p_type, p_id) then
    raise exception 'Không có quyền truy cập nội dung này';
  end if;
  perform set_config('app.bypass_guard', '1', true);
  if p_type = 'document' then
    update public.documents set view_count = view_count + 1 where id = p_id;
  elsif p_type = 'video' then
    update public.videos set view_count = view_count + 1 where id = p_id;
  end if;
end $$;

create or replace function public.increment_download(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_view_content('document', p_id) then
    raise exception 'Không có quyền truy cập nội dung này';
  end if;
  perform set_config('app.bypass_guard', '1', true);
  update public.documents set download_count = download_count + 1 where id = p_id;
end $$;

-- Ghi nhật ký hoạt động (client chỉ ghi được cho chính mình)
create or replace function public.log_activity(
  p_action text, p_content_type text default null, p_content_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.activity_logs(user_id, action, content_type, content_id, metadata)
  values (auth.uid(), p_action, p_content_type, p_content_id, coalesce(p_metadata, '{}'::jsonb));
end $$;

-- ---------------------------------------------------------------------
-- Tổng hợp điểm đánh giá khi có thay đổi ratings
-- ---------------------------------------------------------------------
create or replace function public.refresh_rating_aggregate()
returns trigger language plpgsql security definer set search_path = public as $$
declare t text; i uuid; avg_s numeric; cnt int;
begin
  t := coalesce(new.content_type, old.content_type);
  i := coalesce(new.content_id, old.content_id);
  select coalesce(round(avg(score)::numeric, 2), 0), count(*) into avg_s, cnt
  from public.ratings where content_type = t and content_id = i;
  perform set_config('app.bypass_guard', '1', true);
  if t = 'document' then
    update public.documents set rating_avg = avg_s, rating_count = cnt where id = i;
  else
    update public.videos set rating_avg = avg_s, rating_count = cnt where id = i;
  end if;
  return null;
end $$;

create trigger ratings_aggregate after insert or update or delete on public.ratings
  for each row execute function public.refresh_rating_aggregate();

-- ---------------------------------------------------------------------
-- Tìm kiếm toàn hệ thống (security invoker => RLS tự lọc nội dung được phép xem)
-- ---------------------------------------------------------------------
create or replace function public.search_content(
  p_query    text    default null,
  p_type     text    default 'all',      -- all | document | video
  p_subject  uuid    default null,
  p_grade    uuid    default null,
  p_ext      text    default null,       -- chỉ áp dụng cho tài liệu
  p_from     date    default null,
  p_sort     text    default 'relevance',-- relevance | newest | popular | rating | views
  p_limit    int     default 20,
  p_offset   int     default 0
) returns table (
  content_type text, id uuid, title text, description text, thumbnail_path text,
  owner_id uuid, owner_name text, subject_id uuid, subject_name text,
  file_ext text, file_size bigint, duration_seconds int,
  view_count bigint, rating_avg numeric, created_at timestamptz,
  rank real, total_count bigint
)
language plpgsql stable set search_path = public as $$
declare
  v_clean text;
  v_tsq   tsquery;
  v_like  text;
begin
  p_limit := least(greatest(coalesce(p_limit, 20), 1), 100);
  p_offset := greatest(coalesce(p_offset, 0), 0);

  v_clean := trim(regexp_replace(public.immutable_unaccent(lower(coalesce(p_query, ''))), '[^[:alnum:]]+', ' ', 'g'));
  if v_clean <> '' then
    v_tsq := to_tsquery('simple', array_to_string(
      array(select w || ':*' from unnest(regexp_split_to_array(v_clean, '\s+')) as w where w <> ''), ' & '));
    v_like := '%' || v_clean || '%';
  end if;

  return query
  with base as (
    select 'document'::text as content_type, d.id, d.title, d.description, d.thumbnail_path,
           d.owner_id, p.full_name as owner_name, d.subject_id, s.name as subject_name,
           d.file_ext, d.file_size, null::int as duration_seconds,
           d.view_count, d.rating_avg, d.created_at,
           case when v_tsq is null then 0 else ts_rank(d.search_vector, v_tsq) end::real as rank
    from public.documents d
    join public.profiles p on p.id = d.owner_id
    left join public.subjects s on s.id = d.subject_id
    where p_type in ('all', 'document')
      and (p_subject is null or d.subject_id = p_subject)
      and (p_grade is null or s.grade_id = p_grade)
      and (p_ext is null or d.file_ext = lower(p_ext))
      and (p_from is null or d.created_at >= p_from)
      and (v_tsq is null
           or d.search_vector @@ v_tsq
           or public.immutable_unaccent(lower(d.title)) like v_like
           or exists (select 1 from public.document_tags dt join public.tags t on t.id = dt.tag_id
                      where dt.document_id = d.id and public.immutable_unaccent(lower(t.name)) like v_like))
    union all
    select 'video'::text, v.id, v.title, v.description, v.thumbnail_path,
           v.owner_id, p.full_name, v.subject_id, s.name,
           null::text, v.file_size, v.duration_seconds,
           v.view_count, v.rating_avg, v.created_at,
           case when v_tsq is null then 0 else ts_rank(v.search_vector, v_tsq) end::real
    from public.videos v
    join public.profiles p on p.id = v.owner_id
    left join public.subjects s on s.id = v.subject_id
    where p_type in ('all', 'video')
      and p_ext is null
      and (p_subject is null or v.subject_id = p_subject)
      and (p_grade is null or s.grade_id = p_grade)
      and (p_from is null or v.created_at >= p_from)
      and (v_tsq is null
           or v.search_vector @@ v_tsq
           or public.immutable_unaccent(lower(v.title)) like v_like
           or exists (select 1 from public.video_tags vt join public.tags t on t.id = vt.tag_id
                      where vt.video_id = v.id and public.immutable_unaccent(lower(t.name)) like v_like))
  )
  select b.content_type, b.id, b.title, b.description, b.thumbnail_path,
         b.owner_id, b.owner_name, b.subject_id, b.subject_name,
         b.file_ext, b.file_size, b.duration_seconds,
         b.view_count, b.rating_avg, b.created_at, b.rank,
         count(*) over () as total_count
  from base b
  order by
    case when p_sort = 'relevance' and v_tsq is not null then b.rank end desc nulls last,
    case when p_sort in ('popular', 'views') then b.view_count end desc nulls last,
    case when p_sort = 'rating' then b.rating_avg end desc nulls last,
    b.created_at desc
  limit p_limit offset p_offset;
end $$;

-- Gợi ý từ khóa: tiêu đề + tag khớp tiền tố (không dấu)
create or replace function public.search_suggestions(p_query text, p_limit int default 8)
returns table (suggestion text, kind text)
language sql stable set search_path = public as $$
  with q as (
    select '%' || trim(public.immutable_unaccent(lower(coalesce(p_query, '')))) || '%' as pat
  )
  (select d.title, 'document'::text from public.documents d, q
     where length(trim(p_query)) >= 2 and public.immutable_unaccent(lower(d.title)) like q.pat
     order by d.view_count desc limit p_limit)
  union all
  (select v.title, 'video'::text from public.videos v, q
     where length(trim(p_query)) >= 2 and public.immutable_unaccent(lower(v.title)) like q.pat
     order by v.view_count desc limit p_limit)
  union all
  (select t.name, 'tag'::text from public.tags t, q
     where length(trim(p_query)) >= 2 and public.immutable_unaccent(lower(t.name)) like q.pat
     limit p_limit)
  limit p_limit;
$$;

-- ---------------------------------------------------------------------
-- Thống kê dashboard (dữ liệu thật từ bảng của chính người dùng)
-- ---------------------------------------------------------------------
create or replace function public.user_weekly_study()
returns table (day date, seconds bigint)
language sql stable set search_path = public as $$
  select g.d::date as day, coalesce(sum(ls.seconds), 0)::bigint as seconds
  from generate_series(current_date - 6, current_date, interval '1 day') as g(d)
  left join public.learning_sessions ls on ls.day = g.d::date and ls.user_id = auth.uid()
  group by g.d order by g.d;
$$;

create or replace function public.user_dashboard_stats()
returns table (saved_count bigint, videos_watched bigint, total_seconds bigint, completed_count bigint)
language sql stable set search_path = public as $$
  select
    (select count(*) from public.favorites where user_id = auth.uid()),
    (select count(*) from public.video_progress where user_id = auth.uid() and watched_seconds > 0),
    (select coalesce(sum(seconds), 0) from public.learning_sessions where user_id = auth.uid()),
    ((select count(*) from public.video_progress where user_id = auth.uid() and completed)
     + (select count(*) from public.document_progress where user_id = auth.uid() and completed));
$$;

create or replace function public.user_subject_progress()
returns table (subject_id uuid, subject_name text, total_items bigint, completed_items bigint)
language sql stable set search_path = public as $$
  with items as (
    select 'document'::text as t, d.id, d.subject_id from public.documents d where d.status = 'approved' and d.visibility = 'public'
    union all
    select 'video', v.id, v.subject_id from public.videos v where v.status = 'approved' and v.visibility = 'public'
  )
  select s.id, s.name,
         count(i.id)::bigint,
         count(i.id) filter (where
           (i.t = 'document' and exists (select 1 from public.document_progress dp where dp.user_id = auth.uid() and dp.document_id = i.id and dp.completed))
           or (i.t = 'video' and exists (select 1 from public.video_progress vp where vp.user_id = auth.uid() and vp.video_id = i.id and vp.completed))
         )::bigint
  from public.subject_follows sf
  join public.subjects s on s.id = sf.subject_id
  left join items i on i.subject_id = s.id
  where sf.user_id = auth.uid()
  group by s.id, s.name
  order by s.name;
$$;

-- ---------------------------------------------------------------------
-- Thống kê quản trị (chỉ admin)
-- ---------------------------------------------------------------------
create or replace function public.admin_overview()
returns table (
  total_users bigint, active_users bigint, total_documents bigint, total_videos bigint,
  pending_documents bigint, pending_videos bigint, open_reports bigint,
  document_bytes bigint, video_bytes bigint, total_views bigint, total_downloads bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Chỉ admin được xem thống kê này'; end if;
  return query select
    (select count(*) from public.profiles),
    (select count(*) from public.profiles where is_active),
    (select count(*) from public.documents),
    (select count(*) from public.videos),
    (select count(*) from public.documents where status = 'pending'),
    (select count(*) from public.videos where status = 'pending'),
    (select count(*) from public.reports where status = 'open'),
    (select coalesce(sum(file_size), 0) from public.documents),
    (select coalesce(sum(file_size), 0) from public.videos),
    (select coalesce(sum(view_count), 0) from public.documents) + (select coalesce(sum(view_count), 0) from public.videos),
    (select coalesce(sum(download_count), 0) from public.documents);
end $$;

create or replace function public.admin_uploads_by_day(p_days int default 30)
returns table (day date, documents bigint, videos bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Chỉ admin được xem thống kê này'; end if;
  return query
  select g.d::date,
         (select count(*) from public.documents x where x.created_at::date = g.d::date),
         (select count(*) from public.videos x where x.created_at::date = g.d::date)
  from generate_series(current_date - (least(greatest(p_days, 1), 365) - 1), current_date, interval '1 day') as g(d)
  order by g.d;
end $$;

-- Thống kê của contributor: lượt xem / tải nội dung do mình đăng
create or replace function public.contributor_stats()
returns table (documents bigint, videos bigint, views bigint, downloads bigint)
language sql stable set search_path = public as $$
  select
    (select count(*) from public.documents where owner_id = auth.uid()),
    (select count(*) from public.videos where owner_id = auth.uid()),
    (select coalesce(sum(view_count), 0) from public.documents where owner_id = auth.uid())
      + (select coalesce(sum(view_count), 0) from public.videos where owner_id = auth.uid()),
    (select coalesce(sum(download_count), 0) from public.documents where owner_id = auth.uid());
$$;

-- =====================================================================
-- ROW LEVEL SECURITY
-- =====================================================================
alter table public.roles                enable row level security;
alter table public.profiles             enable row level security;
alter table public.education_levels     enable row level security;
alter table public.grades               enable row level security;
alter table public.subjects             enable row level security;
alter table public.chapters             enable row level security;
alter table public.topics               enable row level security;
alter table public.category_suggestions enable row level security;
alter table public.tags                 enable row level security;
alter table public.documents            enable row level security;
alter table public.document_versions    enable row level security;
alter table public.document_tags        enable row level security;
alter table public.videos               enable row level security;
alter table public.video_tags           enable row level security;
alter table public.video_progress       enable row level security;
alter table public.document_progress    enable row level security;
alter table public.learning_sessions    enable row level security;
alter table public.favorites            enable row level security;
alter table public.collections          enable row level security;
alter table public.collection_items     enable row level security;
alter table public.notes                enable row level security;
alter table public.lesson_plans         enable row level security;
alter table public.lesson_plan_items    enable row level security;
alter table public.subject_follows      enable row level security;
alter table public.user_follows         enable row level security;
alter table public.comments             enable row level security;
alter table public.ratings              enable row level security;
alter table public.reports              enable row level security;
alter table public.share_permissions    enable row level security;
alter table public.notifications        enable row level security;
alter table public.activity_logs        enable row level security;

-- roles + phân loại: đọc cho người đã đăng nhập, ghi chỉ admin
create policy roles_read on public.roles for select to authenticated using (true);

create policy levels_read  on public.education_levels for select to authenticated using (true);
create policy levels_admin on public.education_levels for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy grades_read  on public.grades for select to authenticated using (true);
create policy grades_admin on public.grades for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy subjects_read  on public.subjects for select to authenticated using (true);
create policy subjects_admin on public.subjects for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy chapters_read  on public.chapters for select to authenticated using (true);
create policy chapters_admin on public.chapters for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy topics_read  on public.topics for select to authenticated using (true);
create policy topics_admin on public.topics for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- profiles
create policy profiles_read   on public.profiles for select to authenticated using (true);
create policy profiles_update_self  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- đề xuất danh mục
create policy suggestions_insert on public.category_suggestions for insert to authenticated
  with check (suggested_by = auth.uid() and public.is_contributor());
create policy suggestions_read on public.category_suggestions for select to authenticated
  using (suggested_by = auth.uid() or public.is_admin());
create policy suggestions_admin on public.category_suggestions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy suggestions_admin_delete on public.category_suggestions for delete to authenticated
  using (public.is_admin());

-- tags
create policy tags_read   on public.tags for select to authenticated using (true);
create policy tags_insert on public.tags for insert to authenticated with check (public.is_contributor());
create policy tags_admin  on public.tags for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy tags_admin_del on public.tags for delete to authenticated using (public.is_admin());

-- documents
create policy documents_select on public.documents for select to authenticated using (
  (status = 'approved' and visibility = 'public')
  or owner_id = auth.uid()
  or public.is_admin()
  or exists (select 1 from public.share_permissions sp
             where sp.content_type = 'document' and sp.content_id = documents.id
               and sp.granted_to = auth.uid() and (sp.expires_at is null or sp.expires_at > now()))
);
create policy documents_insert on public.documents for insert to authenticated
  with check (owner_id = auth.uid() and public.is_contributor());
create policy documents_update on public.documents for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
create policy documents_delete on public.documents for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());

create policy doc_versions_select on public.document_versions for select to authenticated
  using (public.can_view_content('document', document_id));
create policy doc_versions_insert on public.document_versions for insert to authenticated
  with check (public.owns_content('document', document_id) and created_by = auth.uid());
create policy doc_versions_delete on public.document_versions for delete to authenticated
  using (public.owns_content('document', document_id));

create policy doc_tags_select on public.document_tags for select to authenticated
  using (public.can_view_content('document', document_id));
create policy doc_tags_write on public.document_tags for insert to authenticated
  with check (public.owns_content('document', document_id));
create policy doc_tags_delete on public.document_tags for delete to authenticated
  using (public.owns_content('document', document_id));

-- videos
create policy videos_select on public.videos for select to authenticated using (
  (status = 'approved' and visibility = 'public')
  or owner_id = auth.uid()
  or public.is_admin()
  or exists (select 1 from public.share_permissions sp
             where sp.content_type = 'video' and sp.content_id = videos.id
               and sp.granted_to = auth.uid() and (sp.expires_at is null or sp.expires_at > now()))
);
create policy videos_insert on public.videos for insert to authenticated
  with check (owner_id = auth.uid() and public.is_contributor());
create policy videos_update on public.videos for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
create policy videos_delete on public.videos for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());

create policy video_tags_select on public.video_tags for select to authenticated
  using (public.can_view_content('video', video_id));
create policy video_tags_write on public.video_tags for insert to authenticated
  with check (public.owns_content('video', video_id));
create policy video_tags_delete on public.video_tags for delete to authenticated
  using (public.owns_content('video', video_id));

-- dữ liệu học tập cá nhân: chỉ chủ sở hữu
create policy video_progress_own on public.video_progress for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_content('video', video_id));
create policy document_progress_own on public.document_progress for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_content('document', document_id));
create policy sessions_select on public.learning_sessions for select to authenticated using (user_id = auth.uid());
create policy sessions_insert on public.learning_sessions for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_content(content_type, content_id));

create policy favorites_own on public.favorites for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_content(content_type, content_id));

create policy collections_own on public.collections for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy collection_items_own on public.collection_items for all to authenticated
  using (exists (select 1 from public.collections c where c.id = collection_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.collections c where c.id = collection_id and c.owner_id = auth.uid())
              and public.can_view_content(content_type, content_id));

create policy notes_own on public.notes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_content(content_type, content_id));

create policy lesson_plans_own on public.lesson_plans for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy lesson_plan_items_own on public.lesson_plan_items for all to authenticated
  using (exists (select 1 from public.lesson_plans p where p.id = plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.lesson_plans p where p.id = plan_id and p.user_id = auth.uid())
              and public.can_view_content(content_type, content_id));

create policy subject_follows_own on public.subject_follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy user_follows_read on public.user_follows for select to authenticated using (true);
create policy user_follows_insert on public.user_follows for insert to authenticated with check (follower_id = auth.uid());
create policy user_follows_delete on public.user_follows for delete to authenticated using (follower_id = auth.uid());

-- cộng đồng
create policy comments_select on public.comments for select to authenticated using (
  public.can_view_content(content_type, content_id)
  and (not is_hidden or user_id = auth.uid() or public.is_admin())
);
create policy comments_insert on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_content(content_type, content_id));
create policy comments_update_own on public.comments for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and is_hidden = false);
create policy comments_update_admin on public.comments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy comments_delete on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy ratings_select on public.ratings for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ratings_write on public.ratings for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_content(content_type, content_id));
create policy ratings_update on public.ratings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ratings_delete on public.ratings for delete to authenticated using (user_id = auth.uid());

create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());
create policy reports_admin on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy reports_admin_del on public.reports for delete to authenticated using (public.is_admin());

create policy shares_select on public.share_permissions for select to authenticated
  using (granted_by = auth.uid() or granted_to = auth.uid() or public.is_admin());
create policy shares_insert on public.share_permissions for insert to authenticated
  with check (granted_by = auth.uid() and public.owns_content(content_type, content_id));
create policy shares_delete on public.share_permissions for delete to authenticated
  using (granted_by = auth.uid() or public.is_admin());

create policy notifications_own_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

create policy activity_select on public.activity_logs for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- activity_logs: KHÔNG có policy insert; chỉ ghi qua public.log_activity()

-- Thu hồi quyền thực thi mặc định của anon trên các hàm thống kê
revoke execute on function public.admin_overview() from anon, public;
revoke execute on function public.admin_uploads_by_day(int) from anon, public;
grant  execute on function public.admin_overview() to authenticated;
grant  execute on function public.admin_uploads_by_day(int) to authenticated;
revoke execute on function public.increment_view(text, uuid) from anon, public;
revoke execute on function public.increment_download(uuid) from anon, public;
revoke execute on function public.log_activity(text, text, uuid, jsonb) from anon, public;
grant  execute on function public.increment_view(text, uuid) to authenticated;
grant  execute on function public.increment_download(uuid) to authenticated;
grant  execute on function public.log_activity(text, text, uuid, jsonb) to authenticated;

-- =====================================================================
-- STORAGE: buckets + policies
-- documents / videos: PRIVATE, truy cập bằng signed URL
-- thumbnails / avatars: public (chỉ ảnh bìa và ảnh đại diện)
-- Đường dẫn bắt buộc: {user_id}/{uuid}-{tên-file}
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('documents', 'documents', false, 52428800, array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'application/zip', 'application/x-zip-compressed',
    'image/png', 'image/jpeg', 'image/webp']),
  ('videos', 'videos', false, 524288000, array[
    'video/mp4', 'video/webm', 'text/vtt', 'application/x-subrip']),
  ('thumbnails', 'thumbnails', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- documents bucket
create policy "documents_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.is_contributor()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents_read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.documents d
               where d.storage_path = storage.objects.name and public.can_view_content('document', d.id))
  ));
create policy "documents_modify" on storage.objects for update to authenticated
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "documents_remove" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- videos bucket (gồm cả file phụ đề)
create policy "videos_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.is_contributor()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "videos_read" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (
    public.is_admin()
    or (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.videos v
               where (v.storage_path = storage.objects.name or v.subtitle_path = storage.objects.name)
                 and public.can_view_content('video', v.id))
  ));
create policy "videos_modify" on storage.objects for update to authenticated
  using (bucket_id = 'videos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "videos_remove" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- thumbnails + avatars (public read do bucket public; ghi theo thư mục của chính mình)
create policy "thumbs_upload" on storage.objects for insert to authenticated
  with check (bucket_id in ('thumbnails', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "thumbs_modify" on storage.objects for update to authenticated
  using (bucket_id in ('thumbnails', 'avatars') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "thumbs_remove" on storage.objects for delete to authenticated
  using (bucket_id in ('thumbnails', 'avatars') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- >>>>> supabase/migrations/0003_notifications_cleanup.sql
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

-- >>>>> supabase/migrations/0004_renditions_ratelimit.sql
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

-- >>>>> supabase/migrations/0005_share_lookup.sql
-- =====================================================================
-- 0005: Tra cứu người dùng theo email để chia sẻ (chỉ service_role gọi được)
-- =====================================================================
create or replace function public.find_user_id_by_email(p_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select u.id from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(p_email)) and p.is_active
  limit 1;
$$;
revoke execute on function public.find_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_id_by_email(text) to service_role;

-- >>>>> supabase/migrations/0006_redesign.sql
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

-- >>>>> supabase/migrations/0007_video_quality.sql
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

-- >>>>> supabase/migrations/0008_community_documents.sql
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

-- 0009: Đề thi dạng bảng: chương/chủ đề và số thứ tự
alter table public.documents
  add column if not exists chapter text check (char_length(chapter) <= 150),
  add column if not exists sort_order int check (sort_order > 0);
create index if not exists documents_chapter_idx on public.documents(subject_id, chapter, sort_order);

-- 0010: Đề thi theo chương chỉ dành cho admin và tài khoản đã duyệt
drop policy if exists documents_exam_member on public.documents;
create policy documents_exam_member on public.documents as restrictive for select to authenticated
  using (chapter is null or public.is_member());
drop policy if exists documents_exam_insert on public.documents;
create policy documents_exam_insert on public.documents as restrictive for insert to authenticated
  with check (chapter is null or public.is_member());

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

-- 0013: Cài đặt chung của web (link Facebook, Zalo hỗ trợ...). Ai cũng đọc được, chỉ admin được sửa.
create table if not exists public.site_settings (
  key text primary key check (char_length(key) <= 50),
  value text not null default '' check (char_length(value) <= 300),
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;

drop policy if exists site_settings_read on public.site_settings;
create policy site_settings_read on public.site_settings for select to anon, authenticated using (true);

drop policy if exists site_settings_admin_write on public.site_settings;
create policy site_settings_admin_write on public.site_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.site_settings (key, value) values ('facebook_url', ''), ('zalo_url', '')
on conflict (key) do nothing;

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

-- 0015: Phòng học nhóm (gọi video). Thành viên đã duyệt tạo và vào phòng.
create table if not exists public.study_rooms (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 1 and 60),
  host_id          uuid not null references public.profiles(id) on delete cascade,
  max_participants int not null default 6 check (max_participants between 2 and 8),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);
create index if not exists study_rooms_active_idx on public.study_rooms(is_active, created_at desc);
alter table public.study_rooms enable row level security;

drop policy if exists study_rooms_read on public.study_rooms;
create policy study_rooms_read on public.study_rooms for select to authenticated using (public.is_member());

drop policy if exists study_rooms_insert on public.study_rooms;
create policy study_rooms_insert on public.study_rooms for insert to authenticated
  with check (host_id = auth.uid() and public.is_member());

drop policy if exists study_rooms_update on public.study_rooms;
create policy study_rooms_update on public.study_rooms for update to authenticated
  using (host_id = auth.uid() or public.is_admin()) with check (host_id = auth.uid() or public.is_admin());

drop policy if exists study_rooms_delete on public.study_rooms;
create policy study_rooms_delete on public.study_rooms for delete to authenticated
  using (host_id = auth.uid() or public.is_admin());

-- 0016: Phòng công khai hoặc riêng tư (cần mật khẩu), không giới hạn số người.
create extension if not exists pgcrypto with schema extensions;

alter table public.study_rooms add column if not exists is_private boolean not null default false;
alter table public.study_rooms drop constraint if exists study_rooms_max_participants_check;
alter table public.study_rooms alter column max_participants set default 0;

-- Mật khẩu (đã băm) và khóa của kênh trao đổi, không ai đọc trực tiếp được
create table if not exists public.study_room_secrets (
  room_id       uuid primary key references public.study_rooms(id) on delete cascade,
  channel_key   text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  password_hash text
);
alter table public.study_room_secrets enable row level security;
revoke all on public.study_room_secrets from anon, authenticated;

create table if not exists public.study_room_attempts (
  room_id   uuid not null references public.study_rooms(id) on delete cascade,
  user_id   uuid not null,
  fails     int  not null default 0,
  last_fail timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.study_room_attempts enable row level security;
revoke all on public.study_room_attempts from anon, authenticated;

-- Chỉ tạo phòng qua hàm bên dưới để mật khẩu luôn được băm
drop policy if exists study_rooms_insert on public.study_rooms;

create or replace function public.create_study_room(p_name text, p_password text default '')
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid; pw text := coalesce(p_password, '');
begin
  if auth.uid() is null or not public.is_member() then
    raise exception 'Tài khoản của bạn chưa được duyệt';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 then
    raise exception 'Tên phòng từ 1 đến 60 ký tự';
  end if;
  if pw <> '' and char_length(pw) not between 4 and 64 then
    raise exception 'Mật khẩu phòng từ 4 đến 64 ký tự';
  end if;
  if (select count(*) from public.study_rooms where host_id = auth.uid() and is_active) >= 3 then
    raise exception 'Bạn đang mở 3 phòng. Hãy đóng bớt phòng cũ trước.';
  end if;
  insert into public.study_rooms (name, host_id, is_private, max_participants)
  values (btrim(p_name), auth.uid(), pw <> '', 0) returning id into rid;
  insert into public.study_room_secrets (room_id, password_hash)
  values (rid, case when pw <> '' then crypt(pw, gen_salt('bf', 10)) end);
  return rid;
end $$;

-- Xin vào phòng: trả về khóa kênh nếu được phép, hoặc mã lỗi bắt đầu bằng "!"
create or replace function public.join_study_room(p_room_id uuid, p_password text default '')
returns text language plpgsql security definer set search_path = public, extensions as $$
declare r public.study_rooms; s public.study_room_secrets; f public.study_room_attempts;
begin
  if auth.uid() is null or not public.is_member() then return '!not_member'; end if;
  select * into r from public.study_rooms where id = p_room_id and is_active;
  if not found then return '!closed'; end if;
  insert into public.study_room_secrets (room_id) values (p_room_id) on conflict do nothing;
  select * into s from public.study_room_secrets where room_id = p_room_id;

  if r.is_private and r.host_id <> auth.uid() and not public.is_admin() then
    if coalesce(p_password, '') = '' then return '!need_password'; end if;
    select * into f from public.study_room_attempts where room_id = p_room_id and user_id = auth.uid();
    if found and f.fails >= 5 and f.last_fail > now() - interval '10 minutes' then return '!too_many_attempts'; end if;
    if s.password_hash is null or crypt(coalesce(p_password, ''), s.password_hash) <> s.password_hash then
      insert into public.study_room_attempts (room_id, user_id, fails, last_fail) values (p_room_id, auth.uid(), 1, now())
      on conflict (room_id, user_id) do update
        set fails = case when public.study_room_attempts.last_fail > now() - interval '10 minutes' then public.study_room_attempts.fails + 1 else 1 end,
            last_fail = now();
      return '!wrong_password';
    end if;
    delete from public.study_room_attempts where room_id = p_room_id and user_id = auth.uid();
  end if;
  return s.channel_key;
end $$;

revoke execute on function public.create_study_room(text, text), public.join_study_room(uuid, text) from public, anon;
grant execute on function public.create_study_room(text, text), public.join_study_room(uuid, text) to authenticated;
