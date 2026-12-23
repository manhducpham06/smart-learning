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
