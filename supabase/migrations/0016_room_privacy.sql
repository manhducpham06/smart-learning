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
