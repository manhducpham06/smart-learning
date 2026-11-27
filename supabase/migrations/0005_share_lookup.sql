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
