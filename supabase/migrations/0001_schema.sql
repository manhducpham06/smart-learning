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
