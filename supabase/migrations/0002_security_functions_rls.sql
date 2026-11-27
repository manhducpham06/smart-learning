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
