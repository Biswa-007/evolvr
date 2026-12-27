-- 0011_daily_presence.sql
-- Daily presence tracking: records that a user opened the app on a given
-- local calendar day. Intentionally grants NO XP and does not affect the
-- existing action streak. One row per (user, local date), idempotent.

create table if not exists public.daily_presence (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null references auth.users(id) on delete cascade,
  presence_date date        not null,
  timezone      text        not null default 'UTC',
  created_at    timestamptz not null default now(),
  unique (user_id, presence_date)
);

-- Index for fast per-user chronological lookups
create index if not exists idx_daily_presence_user_date
  on public.daily_presence(user_id, presence_date desc);

-- Row-level security
alter table public.daily_presence enable row level security;

drop policy if exists "daily_presence_select_own" on public.daily_presence;
create policy "daily_presence_select_own"
  on public.daily_presence for select
  to authenticated
  using (auth.uid() = user_id);

-- All writes must go through record_daily_presence() so clients cannot
-- forge or backdate presence rows via direct PostgREST inserts.
drop policy if exists "daily_presence_insert_own" on public.daily_presence;

revoke all on table public.daily_presence from public, anon, authenticated;
grant select on table public.daily_presence to authenticated;

-- record_daily_presence(p_timezone text)
-- Upserts one presence row for the caller's current local date.
-- Validates p_timezone against pg_timezone_names (falling back to 'UTC').
-- Returns void. Grants NO XP.
create or replace function public.record_daily_presence(p_timezone text default 'UTC')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tz text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select name into v_tz
  from pg_catalog.pg_timezone_names
  where name = nullif(trim(p_timezone), '')
  limit 1;
  v_tz := coalesce(v_tz, 'UTC');

  insert into public.daily_presence(user_id, presence_date, timezone)
  values (
    v_user_id,
    (now() at time zone v_tz)::date,
    v_tz
  )
  on conflict (user_id, presence_date) do nothing;
end;
$$;

-- Lock down function access: only authenticated users may call it
revoke all on function public.record_daily_presence(text) from public;
revoke all on function public.record_daily_presence(text) from anon;
grant execute on function public.record_daily_presence(text) to authenticated;
