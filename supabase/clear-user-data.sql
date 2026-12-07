begin;
create or replace function public.clear_user_data(confirmation text)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  owner uuid := auth.uid();
begin
  if public.tientui_allowed_user(owner) is distinct from true then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if confirmation is distinct from 'xóa toàn bộ dữ liệu' then
    raise exception 'Invalid confirmation';
  end if;
  delete from public.transactions where user_id = owner;
  delete from public.daily_notes where user_id = owner;
  delete from public.weekly_notes where user_id = owner;
  delete from public.monthly_settings where user_id = owner;
  delete from public.categories where user_id = owner;
end;
$$;
revoke all on function public.clear_user_data(text) from public, anon, authenticated;
grant execute on function public.clear_user_data(text) to authenticated;
commit;
