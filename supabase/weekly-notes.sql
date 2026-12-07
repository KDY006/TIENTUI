begin;

create table if not exists public.weekly_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  content text not null check (length(btrim(content)) > 0),
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

alter table public.weekly_notes enable row level security;
revoke all on table public.weekly_notes from public, anon, authenticated;
grant select, insert, update, delete on table public.weekly_notes to authenticated;

drop policy if exists tientui_owner on public.weekly_notes;
create policy tientui_owner on public.weekly_notes for all to authenticated using (true) with check (true);

drop policy if exists tientui_whitelist on public.weekly_notes;
create policy tientui_whitelist on public.weekly_notes as restrictive for all to authenticated
  using (public.tientui_allowed_user(user_id))
  with check (public.tientui_allowed_user(user_id));

commit;
