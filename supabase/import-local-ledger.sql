begin;
create or replace function public.import_local_ledger(ledger jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner uuid := auth.uid();
begin
  if public.tientui_allowed_user(owner) is distinct from true then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  insert into public.transactions (id, user_id, transaction_date, note, amount, type)
    select md5(owner::text || ':local:' || row.id)::uuid, owner, row.transaction_date, row.note, row.amount, row.type
    from jsonb_to_recordset(ledger->'transactions') as row(id text, transaction_date date, note text, amount numeric, type text)
    on conflict (id) do nothing;

  insert into public.daily_notes (user_id, note_date, content, pin_type)
    select owner, row.note_date, row.content, row.pin_type
    from jsonb_to_recordset(ledger->'notes') as row(note_date date, content text, pin_type text)
    on conflict (user_id, note_date) do nothing;

  insert into public.weekly_notes (user_id, week_start, content)
    select owner, row.week_start, row.content
    from jsonb_to_recordset(ledger->'weekNotes') as row(week_start date, content text)
    on conflict (user_id, week_start) do nothing;

  insert into public.monthly_settings (user_id, year, month, budget_limit)
    select owner, split_part(period, '-', 1)::int, split_part(period, '-', 2)::int, limit_value::numeric
    from jsonb_each_text(ledger->'budgets') as budget(period, limit_value)
    on conflict (user_id, year, month) do nothing;
end;
$$;
revoke all on function public.import_local_ledger(jsonb) from public, anon, authenticated;
grant execute on function public.import_local_ledger(jsonb) to authenticated;
commit;
