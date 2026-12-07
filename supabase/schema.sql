begin;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  type text not null check (type in ('income', 'expense')),
  color text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  amount numeric(15, 2) not null check (amount > 0 and amount <> 'NaN'::numeric),
  type text not null check (type in ('income', 'expense', 'fund_in', 'fund_out')),
  transaction_date date not null,
  note text not null check (length(btrim(note)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date);

create table if not exists public.daily_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note_date date not null,
  content text not null check (length(btrim(content)) > 0),
  pin_type text not null default 'none' check (pin_type in ('none', 'weekly', 'monthly')),
  created_at timestamptz not null default now(),
  unique (user_id, note_date)
);

create table if not exists public.weekly_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  content text not null check (length(btrim(content)) > 0),
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create table if not exists public.monthly_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  year int not null check (year between 1 and 9999),
  month int not null check (month between 1 and 12),
  budget_limit numeric(15, 2) check (budget_limit > 0 and budget_limit <> 'NaN'::numeric),
  unique (user_id, year, month)
);

-- Replace this placeholder with the same Gmail as VITE_ALLOWED_EMAIL.
create or replace function public.tientui_allowed_user(owner_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select (select auth.uid()) = owner_id
     and lower((select auth.jwt()) ->> 'email') = lower('bongrong009kk@gmail.com')
     and (select auth.jwt()) -> 'app_metadata' ->> 'provider' = 'google';
$$;

revoke all on function public.tientui_allowed_user(uuid) from public, anon, authenticated;
grant execute on function public.tientui_allowed_user(uuid) to authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['categories', 'transactions', 'daily_notes', 'weekly_notes', 'monthly_settings']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', table_name);
    execute format('drop policy if exists tientui_owner on public.%I', table_name);
    execute format('drop policy if exists tientui_whitelist on public.%I', table_name);
    execute format('create policy tientui_owner on public.%I for all to authenticated using (true) with check (true)', table_name);
    execute format('create policy tientui_whitelist on public.%I as restrictive for all to authenticated using (public.tientui_allowed_user(user_id)) with check (public.tientui_allowed_user(user_id))', table_name);
  end loop;
end $$;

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
