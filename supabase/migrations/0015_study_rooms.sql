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
