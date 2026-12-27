-- 0012_security_timezone_hardening.sql
-- Phase 4: Security Hardening, Authoritative RPCs, Idempotency & Timezone Standardisation.
-- Additive and non-destructive: preserves migrations 0001-0011 and all historical rows.
-- Assumes 0001 through 0011 have been applied in order.

-- ============================================================================
-- 1. Timezone Validation & User Local-Date Resolution Helpers
-- ============================================================================

create or replace function public.validate_iana_timezone(p_timezone text)
returns text
language plpgsql
stable
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_tz text;
begin
  if nullif(trim(p_timezone), '') is null then
    return 'UTC';
  end if;

  select name into v_tz
  from pg_catalog.pg_timezone_names
  where name = trim(p_timezone)
  limit 1;

  return coalesce(v_tz, 'UTC');
end;
$$;

create or replace function public.user_local_date(
  p_user_id uuid,
  p_ts timestamptz default now()
)
returns date
language plpgsql
stable
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_caller uuid := auth.uid();
  v_raw_tz text;
  v_tz text;
begin
  if v_caller is not null and p_user_id is distinct from v_caller then
    raise exception 'Forbidden';
  end if;

  select timezone into v_raw_tz
  from public.profiles
  where id = p_user_id;

  v_tz := public.validate_iana_timezone(v_raw_tz);
  return (coalesce(p_ts, now()) at time zone v_tz)::date;
end;
$$;

create or replace function public.sync_user_timezone(p_timezone text)
returns text
language plpgsql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tz text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  v_tz := public.validate_iana_timezone(p_timezone);

  update public.profiles
  set timezone = v_tz
  where id = v_user_id
    and timezone is distinct from v_tz;

  return v_tz;
end;
$$;

create or replace function public.normalize_profile_timezone_before_write()
returns trigger
language plpgsql
set search_path = public, pg_catalog, pg_temp
as $$
begin
  new.timezone := public.validate_iana_timezone(new.timezone);
  return new;
end;
$$;

drop trigger if exists trg_profiles_normalize_timezone on public.profiles;
create trigger trg_profiles_normalize_timezone
  before insert or update of timezone on public.profiles
  for each row execute function public.normalize_profile_timezone_before_write();

-- ============================================================================
-- 2. Additive Integrity Columns & Idempotency Table (Preserving Existing Rows)
-- ============================================================================

alter table public.tasks
  add column if not exists completed_at timestamptz;

create index if not exists idx_tasks_user_active_completed
  on public.tasks(user_id, is_active, completed_at);

alter table public.workouts
  add column if not exists xp_awarded integer not null default 0 check (xp_awarded >= 0),
  add column if not exists counts_as_action boolean not null default true,
  add column if not exists deleted_at timestamptz;

alter table public.study_sessions
  add column if not exists xp_awarded integer not null default 0 check (xp_awarded >= 0),
  add column if not exists counts_as_action boolean not null default true,
  add column if not exists deleted_at timestamptz;

create table if not exists public.progression_idempotency (
  user_id uuid not null references auth.users(id) on delete cascade,
  rpc_name text not null,
  request_key text not null,
  response_payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, rpc_name, request_key)
);

alter table public.progression_idempotency enable row level security;
revoke all on table public.progression_idempotency from public, anon, authenticated;

-- ============================================================================
-- 3. Remediate Permissive RLS & Client Table Privileges (0005 Hardening)
-- ============================================================================

-- ladder_tiers & achievements: authenticated read-only
revoke all on table public.ladder_tiers from public, anon, authenticated;
grant select on table public.ladder_tiers to authenticated;

revoke all on table public.achievements from public, anon, authenticated;
grant select on table public.achievements to authenticated;

-- profiles: allow authenticated select and safe display_name/timezone update only
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

revoke all on table public.profiles from public, anon, authenticated;
grant select, update (display_name, timezone) on table public.profiles to authenticated;

-- stats: strictly read-only for clients; updated solely by SECURITY DEFINER RPCs
drop policy if exists "stats_update_own" on public.stats;
drop policy if exists "stats_insert_own" on public.stats;
drop policy if exists "stats_delete_own" on public.stats;
drop policy if exists "stats_select_own" on public.stats;
create policy "stats_select_own"
  on public.stats for select
  to authenticated
  using (auth.uid() = user_id);
revoke all on table public.stats from public, anon, authenticated;
grant select on table public.stats to authenticated;

-- xp_events: strictly immutable & read-only for clients
drop policy if exists "xp_events_insert_own" on public.xp_events;
drop policy if exists "xp_events_update_own" on public.xp_events;
drop policy if exists "xp_events_delete_own" on public.xp_events;
drop policy if exists "xp_events_select_own" on public.xp_events;
create policy "xp_events_select_own"
  on public.xp_events for select
  to authenticated
  using (auth.uid() = user_id);
revoke all on table public.xp_events from public, anon, authenticated;
grant select on table public.xp_events to authenticated;

-- tasks: read-only for clients; create & deactivate exclusively via RPCs
drop policy if exists "tasks_insert_own" on public.tasks;
drop policy if exists "tasks_update_own" on public.tasks;
drop policy if exists "tasks_delete_own" on public.tasks;
drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own"
  on public.tasks for select
  to authenticated
  using (auth.uid() = user_id);
revoke all on table public.tasks from public, anon, authenticated;
grant select on table public.tasks to authenticated;

-- task_logs: read-only for clients; append-only via complete_task()
drop policy if exists "task_logs_insert_own" on public.task_logs;
drop policy if exists "task_logs_update_own" on public.task_logs;
drop policy if exists "task_logs_delete_own" on public.task_logs;
drop policy if exists "task_logs_select_own" on public.task_logs;
create policy "task_logs_select_own"
  on public.task_logs for select
  to authenticated
  using (auth.uid() = user_id);
revoke all on table public.task_logs from public, anon, authenticated;
grant select on table public.task_logs to authenticated;

-- workouts & workout_exercises: read non-deleted rows only; writes via RPCs
drop policy if exists "workouts_insert_own" on public.workouts;
drop policy if exists "workouts_update_own" on public.workouts;
drop policy if exists "workouts_delete_own" on public.workouts;
drop policy if exists "workouts_select_own" on public.workouts;
create policy "workouts_select_own"
  on public.workouts for select
  to authenticated
  using (auth.uid() = user_id and deleted_at is null);
revoke all on table public.workouts from public, anon, authenticated;
grant select on table public.workouts to authenticated;

drop policy if exists "workout_exercises_insert_own" on public.workout_exercises;
drop policy if exists "workout_exercises_update_own" on public.workout_exercises;
drop policy if exists "workout_exercises_delete_own" on public.workout_exercises;
drop policy if exists "workout_exercises_select_own" on public.workout_exercises;
create policy "workout_exercises_select_own"
  on public.workout_exercises for select
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.workouts w
      where w.id = workout_id
        and w.user_id = auth.uid()
        and w.deleted_at is null
    )
  );
revoke all on table public.workout_exercises from public, anon, authenticated;
grant select on table public.workout_exercises to authenticated;

-- study_sessions: read non-deleted rows only; writes via RPCs
drop policy if exists "study_sessions_insert_own" on public.study_sessions;
drop policy if exists "study_sessions_update_own" on public.study_sessions;
drop policy if exists "study_sessions_delete_own" on public.study_sessions;
drop policy if exists "study_sessions_select_own" on public.study_sessions;
create policy "study_sessions_select_own"
  on public.study_sessions for select
  to authenticated
  using (auth.uid() = user_id and deleted_at is null);
revoke all on table public.study_sessions from public, anon, authenticated;
grant select on table public.study_sessions to authenticated;

-- exercise_ranks, subject_ranks, personal_records, user_achievements: strictly read-only for clients
drop policy if exists "exercise_ranks_insert_own" on public.exercise_ranks;
drop policy if exists "exercise_ranks_update_own" on public.exercise_ranks;
drop policy if exists "exercise_ranks_delete_own" on public.exercise_ranks;
drop policy if exists "exercise_ranks_select_own" on public.exercise_ranks;
create policy "exercise_ranks_select_own"
  on public.exercise_ranks for select
  to authenticated
  using (auth.uid() = user_id);
revoke all on table public.exercise_ranks from public, anon, authenticated;
grant select on table public.exercise_ranks to authenticated;

drop policy if exists "subject_ranks_insert_own" on public.subject_ranks;
drop policy if exists "subject_ranks_update_own" on public.subject_ranks;
drop policy if exists "subject_ranks_delete_own" on public.subject_ranks;
drop policy if exists "subject_ranks_select_own" on public.subject_ranks;
create policy "subject_ranks_select_own"
  on public.subject_ranks for select
  to authenticated
  using (auth.uid() = user_id);
revoke all on table public.subject_ranks from public, anon, authenticated;
grant select on table public.subject_ranks to authenticated;

drop policy if exists "personal_records_insert_own" on public.personal_records;
drop policy if exists "personal_records_update_own" on public.personal_records;
drop policy if exists "personal_records_delete_own" on public.personal_records;
drop policy if exists "personal_records_select_own" on public.personal_records;
create policy "personal_records_select_own"
  on public.personal_records for select
  to authenticated
  using (auth.uid() = user_id);
revoke all on table public.personal_records from public, anon, authenticated;
grant select on table public.personal_records to authenticated;

drop policy if exists "user_achievements_insert_own" on public.user_achievements;
drop policy if exists "user_achievements_update_own" on public.user_achievements;
drop policy if exists "user_achievements_delete_own" on public.user_achievements;
drop policy if exists "user_achievements_select_own" on public.user_achievements;
create policy "user_achievements_select_own"
  on public.user_achievements for select
  to authenticated
  using (auth.uid() = user_id);
revoke all on table public.user_achievements from public, anon, authenticated;
grant select on table public.user_achievements to authenticated;

-- ============================================================================
-- 4. Timezone-Aware & Hardened Helper Functions (0003, 0004, 0006, 0009 Updates)
-- ============================================================================

create or replace function public.character_level_for_user(p_user_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := auth.uid();
  v_level integer;
begin
  if p_user_id is null or (v_caller is not null and p_user_id is distinct from v_caller) then
    raise exception 'Forbidden';
  end if;

  select coalesce(floor(avg(public.level_from_xp(xp)))::integer, 1)
  into v_level
  from public.stats
  where user_id = p_user_id;

  return coalesce(v_level, 1);
end;
$$;

create or replace function public.is_active_on(p_user_id uuid, p_date date)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := auth.uid();
begin
  if p_user_id is null or (v_caller is not null and p_user_id is distinct from v_caller) then
    raise exception 'Forbidden';
  end if;

  return exists(select 1 from public.task_logs where user_id = p_user_id and log_date = p_date)
      or exists(
        select 1 from public.workouts
        where user_id = p_user_id and workout_date = p_date
          and deleted_at is null and counts_as_action = true
      )
      or exists(
        select 1 from public.study_sessions
        where user_id = p_user_id and session_date = p_date
          and deleted_at is null and counts_as_action = true
      );
end;
$$;

create or replace function public.task_current_streak(p_task_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_owner uuid;
  v_streak integer := 0;
  v_today date;
  v_check_date date;
  v_has_today boolean;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select user_id into v_owner from public.tasks where id = p_task_id;
  if not found or v_owner is distinct from v_user_id then
    return 0;
  end if;

  v_today := public.user_local_date(v_user_id, now());
  v_check_date := v_today;

  select exists(select 1 from public.task_logs where task_id = p_task_id and log_date = v_today)
  into v_has_today;

  if not v_has_today then
    v_check_date := v_today - 1;
  end if;

  loop
    if exists(select 1 from public.task_logs where task_id = p_task_id and log_date = v_check_date) then
      v_streak := v_streak + 1;
      v_check_date := v_check_date - 1;
    else
      exit;
    end if;
  end loop;

  return v_streak;
end;
$$;

create or replace function public.task_success_rate(
  p_task_id uuid,
  p_window_days integer default 30
)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_owner uuid;
  v_today date;
  v_days integer := greatest(1, least(365, coalesce(p_window_days, 30)));
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select user_id into v_owner from public.tasks where id = p_task_id;
  if not found or v_owner is distinct from v_user_id then
    return 0;
  end if;

  v_today := public.user_local_date(v_user_id, now());

  select count(*)::integer into v_count
  from public.task_logs
  where task_id = p_task_id
    and log_date > v_today - v_days
    and log_date <= v_today;

  return round(100.0 * v_count / v_days)::integer;
end;
$$;

create or replace function public.profile_current_streak(p_user_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_caller uuid := auth.uid();
  v_streak integer := 0;
  v_today date;
  v_check_date date;
begin
  if p_user_id is null or (v_caller is not null and p_user_id is distinct from v_caller) then
    raise exception 'Forbidden';
  end if;

  v_today := public.user_local_date(p_user_id, now());
  v_check_date := v_today;

  if not public.is_active_on(p_user_id, v_today) then
    v_check_date := v_today - 1;
  end if;

  loop
    if public.is_active_on(p_user_id, v_check_date) then
      v_streak := v_streak + 1;
      v_check_date := v_check_date - 1;
    else
      exit;
    end if;
  end loop;

  return v_streak;
end;
$$;

create or replace function public.profile_longest_streak(p_user_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := auth.uid();
  v_longest integer;
begin
  if p_user_id is null or (v_caller is not null and p_user_id is distinct from v_caller) then
    raise exception 'Forbidden';
  end if;

  with active_dates as (
    select distinct log_date as d from public.task_logs where user_id = p_user_id
    union
    select distinct workout_date from public.workouts
    where user_id = p_user_id and deleted_at is null and counts_as_action = true
    union
    select distinct session_date from public.study_sessions
    where user_id = p_user_id and deleted_at is null and counts_as_action = true
  ),
  grouped as (
    select d, d - (row_number() over (order by d))::integer as grp
    from active_dates
  )
  select coalesce(max(cnt), 0)::integer
  into v_longest
  from (select count(*) as cnt from grouped group by grp) s;

  return coalesce(v_longest, 0);
end;
$$;

create or replace function public.check_and_unlock_achievements(p_user_id uuid)
returns table(slug text, title text, icon text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := auth.uid();
  v_character_level integer;
  v_stat_levels integer[];
  v_inserted_id uuid;
  v_unlocked_ids uuid[] := '{}';
begin
  if p_user_id is null or (v_caller is not null and p_user_id is distinct from v_caller) then
    raise exception 'Forbidden';
  end if;

  v_character_level := public.character_level_for_user(p_user_id);

  select array_agg(public.level_from_xp(xp)) into v_stat_levels
  from public.stats
  where user_id = p_user_id;

  if exists (
    select 1 from public.workouts
    where user_id = p_user_id and deleted_at is null and counts_as_action = true
  ) then
    v_inserted_id := null;
    insert into public.user_achievements (user_id, achievement_id)
    select p_user_id, a.id from public.achievements a where a.slug = 'first_workout'
    on conflict (user_id, achievement_id) do nothing
    returning achievement_id into v_inserted_id;
    if v_inserted_id is not null then
      v_unlocked_ids := array_append(v_unlocked_ids, v_inserted_id);
    end if;
  end if;

  if public.profile_longest_streak(p_user_id) >= 7 then
    v_inserted_id := null;
    insert into public.user_achievements (user_id, achievement_id)
    select p_user_id, a.id from public.achievements a where a.slug = 'seven_day_streak'
    on conflict (user_id, achievement_id) do nothing
    returning achievement_id into v_inserted_id;
    if v_inserted_id is not null then
      v_unlocked_ids := array_append(v_unlocked_ids, v_inserted_id);
    end if;
  end if;

  if v_character_level >= 10 then
    v_inserted_id := null;
    insert into public.user_achievements (user_id, achievement_id)
    select p_user_id, a.id from public.achievements a where a.slug = 'level_10'
    on conflict (user_id, achievement_id) do nothing
    returning achievement_id into v_inserted_id;
    if v_inserted_id is not null then
      v_unlocked_ids := array_append(v_unlocked_ids, v_inserted_id);
    end if;
  end if;

  if public.profile_longest_streak(p_user_id) >= 30 then
    v_inserted_id := null;
    insert into public.user_achievements (user_id, achievement_id)
    select p_user_id, a.id from public.achievements a where a.slug = 'thirty_day_discipline'
    on conflict (user_id, achievement_id) do nothing
    returning achievement_id into v_inserted_id;
    if v_inserted_id is not null then
      v_unlocked_ids := array_append(v_unlocked_ids, v_inserted_id);
    end if;
  end if;

  if exists (
    select 1 from public.exercise_ranks where user_id = p_user_id and tier in ('Titan', 'Olympian')
    union
    select 1 from public.subject_ranks where user_id = p_user_id and tier in ('Titan', 'Olympian')
  ) then
    v_inserted_id := null;
    insert into public.user_achievements (user_id, achievement_id)
    select p_user_id, a.id from public.achievements a where a.slug = 'titan_tier'
    on conflict (user_id, achievement_id) do nothing
    returning achievement_id into v_inserted_id;
    if v_inserted_id is not null then
      v_unlocked_ids := array_append(v_unlocked_ids, v_inserted_id);
    end if;
  end if;

  if v_stat_levels is not null and (
    (select min(l) from unnest(v_stat_levels) l) >= 5
    and (select max(l) from unnest(v_stat_levels) l) - (select min(l) from unnest(v_stat_levels) l) <= 3
  ) then
    v_inserted_id := null;
    insert into public.user_achievements (user_id, achievement_id)
    select p_user_id, a.id from public.achievements a where a.slug = 'balanced_build'
    on conflict (user_id, achievement_id) do nothing
    returning achievement_id into v_inserted_id;
    if v_inserted_id is not null then
      v_unlocked_ids := array_append(v_unlocked_ids, v_inserted_id);
    end if;
  end if;

  return query
    select a.slug, a.title, a.icon
    from public.achievements a
    where a.id = any(v_unlocked_ids);
end;
$$;

create or replace function public.xp_growth_weekly(p_weeks integer default 8)
returns table(week_start date, xp integer)
language plpgsql
stable
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tz text;
  v_today date;
  v_current_week date;
  v_weeks integer := greatest(1, least(52, coalesce(p_weeks, 8)));
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select public.validate_iana_timezone(timezone) into v_tz
  from public.profiles where id = v_user_id;
  v_tz := coalesce(v_tz, 'UTC');

  v_today := (now() at time zone v_tz)::date;
  v_current_week := date_trunc('week', v_today::timestamp)::date;

  return query
    with weeks as (
      select (v_current_week - (i * 7))::date as week_start
      from generate_series(v_weeks - 1, 0, -1) as i
    ),
    local_events as (
      select date_trunc('week', ((e.created_at at time zone v_tz)::date)::timestamp)::date as week_start,
             e.amount
      from public.xp_events e
      where e.user_id = v_user_id
    )
    select w.week_start, greatest(0, coalesce(sum(le.amount), 0))::integer as xp
    from weeks w
    left join local_events le on le.week_start = w.week_start
    group by w.week_start
    order by w.week_start;
end;
$$;

create or replace function public.workout_frequency_weekly(p_weeks integer default 6)
returns table(week_start date, sessions integer)
language plpgsql
stable
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date;
  v_current_week date;
  v_weeks integer := greatest(1, least(52, coalesce(p_weeks, 6)));
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  v_today := public.user_local_date(v_user_id, now());
  v_current_week := date_trunc('week', v_today::timestamp)::date;

  return query
    with weeks as (
      select (v_current_week - (i * 7))::date as week_start
      from generate_series(v_weeks - 1, 0, -1) as i
    )
    select w.week_start, count(wk.id)::integer as sessions
    from weeks w
    left join public.workouts wk
      on wk.user_id = v_user_id
      and wk.deleted_at is null
      and date_trunc('week', wk.workout_date::timestamp)::date = w.week_start
    group by w.week_start
    order by w.week_start;
end;
$$;

create or replace function public.habit_consistency_by_weekday(p_days integer default 28)
returns table(weekday smallint, pct integer)
language plpgsql
stable
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tz text;
  v_today date;
  v_days integer := greatest(7, least(365, coalesce(p_days, 28)));
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select public.validate_iana_timezone(timezone) into v_tz
  from public.profiles where id = v_user_id;
  v_tz := coalesce(v_tz, 'UTC');
  v_today := (now() at time zone v_tz)::date;

  return query
    with habit_ids as (
      select id, (created_at at time zone v_tz)::date as created_date
      from public.tasks
      where user_id = v_user_id and type = 'habit' and is_active
    ),
    recent_days as (
      select (v_today - i)::date as d
      from generate_series(v_days - 1, 0, -1) as i
    ),
    expected as (
      select rd.d, extract(dow from rd.d)::smallint as weekday, count(hi.id) as expected_count
      from recent_days rd
      left join habit_ids hi on hi.created_date <= rd.d
      group by rd.d
    ),
    actual as (
      select tl.log_date as d, count(*) as actual_count
      from public.task_logs tl
      where tl.user_id = v_user_id
        and tl.task_id in (select id from habit_ids)
        and tl.log_date > v_today - v_days
        and tl.log_date <= v_today
      group by tl.log_date
    )
    select e.weekday,
      case when sum(e.expected_count) = 0 then 0
      else round(100.0 * sum(least(e.expected_count, coalesce(a.actual_count, 0))) / sum(e.expected_count))::integer
      end as pct
    from expected e
    left join actual a on a.d = e.d
    group by e.weekday
    order by e.weekday;
end;
$$;

-- ============================================================================
-- 5. Hardened Server-Authoritative Write RPCs (Replacing Client DML & Unsecured RPCs)
-- ============================================================================

create or replace function public.create_task(
  p_title text,
  p_type text,
  p_difficulty text,
  p_stat_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_title text := trim(coalesce(p_title, ''));
  v_xp_reward integer;
  v_active_count integer;
  v_task public.tasks%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if length(v_title) < 1 or length(v_title) > 120 then
    raise exception 'Task title must be between 1 and 120 characters';
  end if;

  if p_type not in ('habit', 'quest') then
    raise exception 'Invalid task type';
  end if;

  if p_difficulty not in ('small', 'medium', 'hard', 'major') then
    raise exception 'Invalid task difficulty';
  end if;

  if p_stat_type not in ('strength', 'discipline', 'endurance', 'physique', 'recovery') then
    raise exception 'Invalid stat type';
  end if;

  select count(*)::integer into v_active_count
  from public.tasks
  where user_id = v_user_id and is_active = true and completed_at is null;

  if v_active_count >= 60 then
    raise exception 'Active task limit reached (60)';
  end if;

  v_xp_reward := case p_difficulty
    when 'small' then 10
    when 'medium' then 30
    when 'hard' then 75
    when 'major' then 150
  end;

  insert into public.tasks (user_id, title, type, difficulty, xp_reward, stat_type)
  values (v_user_id, v_title, p_type, p_difficulty, v_xp_reward, p_stat_type)
  returning * into v_task;

  return jsonb_build_object(
    'id', v_task.id,
    'title', v_task.title,
    'type', v_task.type,
    'difficulty', v_task.difficulty,
    'xpReward', v_task.xp_reward,
    'statType', v_task.stat_type
  );
end;
$$;

create or replace function public.deactivate_task(p_task_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  update public.tasks
  set is_active = false
  where id = p_task_id
    and user_id = v_user_id;

  if not found then
    raise exception 'Task not found';
  end if;

  return true;
end;
$$;

drop function if exists public.complete_task(uuid);
create or replace function public.complete_task(
  p_task_id uuid,
  p_request_id text default null,
  p_timezone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_req_key text := nullif(trim(p_request_id), '');
  v_cached jsonb;
  v_tz text;
  v_local_date date;
  v_task public.tasks%rowtype;
  v_reward integer;
  v_old_xp integer;
  v_old_level integer;
  v_new_xp integer;
  v_new_level integer;
  v_old_char_level integer;
  v_new_char_level integer;
  v_old_rank text;
  v_new_rank text;
  v_new_achievements jsonb;
  v_response jsonb;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if v_req_key is not null then
    select response_payload into v_cached
    from public.progression_idempotency
    where user_id = v_user_id
      and rpc_name = 'complete_task'
      and request_key = v_req_key;
    if found then
      return v_cached;
    end if;
  end if;

  if nullif(trim(p_timezone), '') is not null then
    v_tz := public.validate_iana_timezone(p_timezone);
    update public.profiles
    set timezone = v_tz
    where id = v_user_id and timezone is distinct from v_tz;
  end if;

  v_local_date := public.user_local_date(v_user_id, now());

  select * into v_task
  from public.tasks
  where id = p_task_id
    and user_id = v_user_id
    and is_active = true
  for update;

  if not found then
    raise exception 'Task not found or inactive';
  end if;

  if v_task.type = 'quest' then
    if v_task.completed_at is not null
       or exists (select 1 from public.task_logs where task_id = p_task_id) then
      raise exception 'Quest already completed';
    end if;
  elsif exists (
    select 1 from public.task_logs
    where task_id = p_task_id and log_date = v_local_date
  ) then
    raise exception 'Task already completed today';
  end if;

  v_reward := case v_task.difficulty
    when 'small' then 10
    when 'medium' then 30
    when 'hard' then 75
    when 'major' then 150
  end;

  select xp into v_old_xp
  from public.stats
  where user_id = v_user_id and stat_type = v_task.stat_type;

  v_old_level := public.level_from_xp(v_old_xp);
  v_old_char_level := public.character_level_for_user(v_user_id);
  v_old_rank := public.rank_from_level(v_old_char_level);

  insert into public.task_logs (task_id, user_id, log_date)
  values (p_task_id, v_user_id, v_local_date);

  if v_task.type = 'quest' then
    update public.tasks
    set completed_at = now()
    where id = p_task_id and user_id = v_user_id;
  end if;

  update public.stats
  set xp = xp + v_reward
  where user_id = v_user_id and stat_type = v_task.stat_type
  returning xp into v_new_xp;

  insert into public.xp_events (user_id, stat_type, amount, source_type, source_id)
  values (v_user_id, v_task.stat_type, v_reward, 'task', p_task_id);

  v_new_level := public.level_from_xp(v_new_xp);
  v_new_char_level := public.character_level_for_user(v_user_id);
  v_new_rank := public.rank_from_level(v_new_char_level);

  select coalesce(jsonb_agg(jsonb_build_object('title', title, 'icon', icon)), '[]'::jsonb)
  into v_new_achievements
  from public.check_and_unlock_achievements(v_user_id);

  v_response := jsonb_build_object(
    'xpGained', v_reward,
    'statType', v_task.stat_type,
    'newStatLevel', v_new_level,
    'leveledUp', v_new_level > v_old_level,
    'newCharacterLevel', v_new_char_level,
    'rankChanged', v_new_rank <> v_old_rank,
    'newRank', v_new_rank,
    'newAchievements', v_new_achievements
  );

  if v_req_key is not null then
    insert into public.progression_idempotency (user_id, rpc_name, request_key, response_payload)
    values (v_user_id, 'complete_task', v_req_key, v_response)
    on conflict (user_id, rpc_name, request_key) do nothing;
  end if;

  return v_response;
end;
$$;

drop function if exists public.add_workout(text, integer, jsonb);
create or replace function public.add_workout(
  p_name text,
  p_duration_minutes integer,
  p_exercises jsonb,
  p_request_id text default null,
  p_timezone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_req_key text := nullif(trim(p_request_id), '');
  v_cached jsonb;
  v_tz text;
  v_local_date date;
  v_duration integer := coalesce(p_duration_minutes, 0);
  v_workout_id uuid;
  v_exercise jsonb;
  v_exercise_name text;
  v_valid_sets integer := 0;
  v_total_valid_reps integer := 0;
  v_xp_gain integer := 0;
  v_counts_as_action boolean := false;
  v_old_xp integer;
  v_old_level integer;
  v_new_xp integer;
  v_new_level integer;
  v_old_char_level integer;
  v_new_char_level integer;
  v_old_rank text;
  v_new_rank text;
  v_existing public.exercise_ranks%rowtype;
  v_ex_valid_reps integer;
  v_lp_gain integer;
  v_promo record;
  v_promotion jsonb := null;
  v_set jsonb;
  v_weight_type text;
  v_weight numeric;
  v_reps integer;
  v_best_1rm numeric;
  v_set_1rm numeric;
  v_new_pr jsonb := null;
  v_new_achievements jsonb := '[]'::jsonb;
  v_response jsonb;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if v_req_key is not null then
    select response_payload into v_cached
    from public.progression_idempotency
    where user_id = v_user_id
      and rpc_name = 'add_workout'
      and request_key = v_req_key;
    if found then
      return v_cached;
    end if;
  end if;

  if v_duration < 0 or v_duration > 600 then
    raise exception 'Workout duration must be between 0 and 600 minutes';
  end if;

  if p_exercises is null or jsonb_typeof(p_exercises) <> 'array'
     or jsonb_array_length(p_exercises) < 1 or jsonb_array_length(p_exercises) > 30 then
    raise exception 'A workout must include between 1 and 30 exercises';
  end if;

  if nullif(trim(p_timezone), '') is not null then
    v_tz := public.validate_iana_timezone(p_timezone);
    update public.profiles
    set timezone = v_tz
    where id = v_user_id and timezone is distinct from v_tz;
  end if;

  v_local_date := public.user_local_date(v_user_id, now());

  -- First pass: validate every exercise & set cleanly before mutating progression
  for v_exercise in select * from jsonb_array_elements(p_exercises)
  loop
    v_exercise_name := trim(coalesce(v_exercise->>'name', ''));
    if length(v_exercise_name) < 1 or length(v_exercise_name) > 100 then
      raise exception 'Exercise name must be between 1 and 100 characters';
    end if;

    if v_exercise->'sets' is null or jsonb_typeof(v_exercise->'sets') <> 'array'
       or jsonb_array_length(v_exercise->'sets') < 1 or jsonb_array_length(v_exercise->'sets') > 20 then
      raise exception 'Each exercise must include between 1 and 20 sets';
    end if;

    for v_set in select * from jsonb_array_elements(v_exercise->'sets')
    loop
      v_weight_type := coalesce(v_set->>'weightType', '');
      if v_weight_type not in ('kg', 'bodyweight') then
        raise exception 'Invalid set weightType';
      end if;

      v_reps := coalesce((v_set->>'reps')::integer, -1);
      if v_reps < 0 or v_reps > 500 then
        raise exception 'Set reps must be between 0 and 500';
      end if;

      v_weight := coalesce((v_set->>'weight')::numeric, 0);
      if v_weight < 0 or v_weight > 1000 then
        raise exception 'Set weight must be between 0 and 1000 kg';
      end if;

      if v_reps >= 1 and (v_weight_type = 'bodyweight' or v_weight > 0) then
        v_valid_sets := v_valid_sets + 1;
        v_total_valid_reps := v_total_valid_reps + v_reps;
      end if;
    end loop;
  end loop;

  if v_duration >= 5 and v_valid_sets >= 1 and v_total_valid_reps >= 1 then
    v_counts_as_action := true;
    v_xp_gain := least(300, greatest(40, v_valid_sets * 18));
  end if;

  insert into public.workouts (user_id, name, workout_date, duration_minutes, xp_awarded, counts_as_action)
  values (
    v_user_id,
    left(coalesce(nullif(trim(p_name), ''), 'Workout'), 120),
    v_local_date,
    v_duration,
    v_xp_gain,
    v_counts_as_action
  )
  returning id into v_workout_id;

  select xp into v_old_xp
  from public.stats
  where user_id = v_user_id and stat_type = 'strength';

  v_old_level := public.level_from_xp(v_old_xp);
  v_old_char_level := public.character_level_for_user(v_user_id);
  v_old_rank := public.rank_from_level(v_old_char_level);
  v_new_xp := v_old_xp;

  for v_exercise in select * from jsonb_array_elements(p_exercises)
  loop
    v_exercise_name := trim(v_exercise->>'name');

    insert into public.workout_exercises (workout_id, user_id, name, sets)
    values (v_workout_id, v_user_id, v_exercise_name, v_exercise->'sets');

    if v_counts_as_action then
      v_best_1rm := null;
      v_ex_valid_reps := 0;
      for v_set in select * from jsonb_array_elements(v_exercise->'sets')
      loop
        v_reps := coalesce((v_set->>'reps')::integer, 0);
        v_weight_type := coalesce(v_set->>'weightType', '');
        v_weight := coalesce((v_set->>'weight')::numeric, 0);
        if v_reps >= 1 and (v_weight_type = 'bodyweight' or v_weight > 0) then
          v_ex_valid_reps := v_ex_valid_reps + v_reps;
          if v_weight_type = 'kg' then
            v_set_1rm := v_weight * (1 + v_reps::numeric / 30.0);
            if v_best_1rm is null or v_set_1rm > v_best_1rm then
              v_best_1rm := v_set_1rm;
            end if;
          end if;
        end if;
      end loop;

      if v_ex_valid_reps > 0 then
        select * into v_existing from public.exercise_ranks
        where user_id = v_user_id and lower(exercise_name) = lower(v_exercise_name);

        if not found then
          insert into public.exercise_ranks (user_id, exercise_name, tier, division, lp, best_estimated_1rm)
          values (v_user_id, v_exercise_name, 'Wood', 3, 0, null)
          returning * into v_existing;
        end if;

        v_lp_gain := public.compute_workout_lp_gain(v_best_1rm, v_existing.best_estimated_1rm, v_ex_valid_reps);
        select * into v_promo from public.advance_ladder(v_existing.tier, v_existing.division, v_existing.lp, v_lp_gain);

        update public.exercise_ranks
        set tier = v_promo.new_tier,
            division = v_promo.new_division,
            lp = v_promo.new_lp,
            best_estimated_1rm = case
              when v_best_1rm is not null and (best_estimated_1rm is null or v_best_1rm > best_estimated_1rm)
              then v_best_1rm else best_estimated_1rm
            end,
            updated_at = now()
        where id = v_existing.id;

        if v_promo.promoted and v_promotion is null then
          v_promotion := jsonb_build_object(
            'name', v_existing.exercise_name,
            'tier', v_promo.new_tier,
            'division', v_promo.new_division
          );
        end if;

        if v_best_1rm is not null and (v_existing.best_estimated_1rm is null or v_best_1rm > v_existing.best_estimated_1rm) then
          insert into public.personal_records (user_id, exercise_name, value, unit, achieved_at)
          values (v_user_id, v_exercise_name, round(v_best_1rm, 1), 'kg', now());
          if v_new_pr is null then
            v_new_pr := jsonb_build_object('exerciseName', v_exercise_name, 'value', round(v_best_1rm, 1));
          end if;
        end if;
      end if;
    end if;
  end loop;

  if v_xp_gain > 0 then
    update public.stats
    set xp = xp + v_xp_gain
    where user_id = v_user_id and stat_type = 'strength'
    returning xp into v_new_xp;

    insert into public.xp_events (user_id, stat_type, amount, source_type, source_id)
    values (v_user_id, 'strength', v_xp_gain, 'workout', v_workout_id);

    select coalesce(jsonb_agg(jsonb_build_object('title', title, 'icon', icon)), '[]'::jsonb)
    into v_new_achievements
    from public.check_and_unlock_achievements(v_user_id);
  end if;

  v_new_level := public.level_from_xp(v_new_xp);
  v_new_char_level := public.character_level_for_user(v_user_id);
  v_new_rank := public.rank_from_level(v_new_char_level);

  v_response := jsonb_build_object(
    'workoutId', v_workout_id,
    'xpGained', v_xp_gain,
    'statType', 'strength',
    'newStatLevel', v_new_level,
    'leveledUp', v_new_level > v_old_level,
    'newCharacterLevel', v_new_char_level,
    'rankChanged', v_new_rank <> v_old_rank,
    'newRank', v_new_rank,
    'promotion', v_promotion,
    'newPr', v_new_pr,
    'newAchievements', v_new_achievements
  );

  if v_req_key is not null then
    insert into public.progression_idempotency (user_id, rpc_name, request_key, response_payload)
    values (v_user_id, 'add_workout', v_req_key, v_response)
    on conflict (user_id, rpc_name, request_key) do nothing;
  end if;

  return v_response;
end;
$$;

drop function if exists public.add_study_session(text, integer, text[], text);
create or replace function public.add_study_session(
  p_subject text,
  p_duration_minutes integer,
  p_topics text[],
  p_notes text,
  p_request_id text default null,
  p_timezone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_req_key text := nullif(trim(p_request_id), '');
  v_cached jsonb;
  v_tz text;
  v_local_date date;
  v_subject text := trim(coalesce(p_subject, ''));
  v_duration integer := coalesce(p_duration_minutes, 0);
  v_topics text[] := coalesce(p_topics, '{}');
  v_session_id uuid;
  v_xp_gain integer := 0;
  v_counts_as_action boolean := false;
  v_old_xp integer;
  v_old_level integer;
  v_new_xp integer;
  v_new_level integer;
  v_old_char_level integer;
  v_new_char_level integer;
  v_old_rank text;
  v_new_rank text;
  v_existing public.subject_ranks%rowtype;
  v_lp_gain integer := 0;
  v_promo record;
  v_promotion jsonb := null;
  v_new_achievements jsonb := '[]'::jsonb;
  v_response jsonb;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if v_req_key is not null then
    select response_payload into v_cached
    from public.progression_idempotency
    where user_id = v_user_id
      and rpc_name = 'add_study_session'
      and request_key = v_req_key;
    if found then
      return v_cached;
    end if;
  end if;

  if length(v_subject) < 1 or length(v_subject) > 120 then
    raise exception 'Subject must be between 1 and 120 characters';
  end if;

  if v_duration < 0 or v_duration > 600 then
    raise exception 'Study duration must be between 0 and 600 minutes';
  end if;

  if coalesce(array_length(v_topics, 1), 0) > 20 then
    raise exception 'A study session can list at most 20 topics';
  end if;

  if nullif(trim(p_timezone), '') is not null then
    v_tz := public.validate_iana_timezone(p_timezone);
    update public.profiles
    set timezone = v_tz
    where id = v_user_id and timezone is distinct from v_tz;
  end if;

  v_local_date := public.user_local_date(v_user_id, now());

  if v_duration >= 10 then
    v_counts_as_action := true;
    v_xp_gain := least(180, greatest(15, round(v_duration / 2.0)::integer));
    v_lp_gain := least(120, greatest(1, round(v_duration / 3.0)::integer));
  elsif v_duration >= 5 then
    v_counts_as_action := true;
    v_xp_gain := greatest(2, round(v_duration / 2.0)::integer);
    v_lp_gain := greatest(1, round(v_duration / 3.0)::integer);
  end if;

  insert into public.study_sessions (
    user_id, subject, session_date, duration_minutes, topics, notes, xp_awarded, counts_as_action
  )
  values (
    v_user_id,
    v_subject,
    v_local_date,
    v_duration,
    v_topics,
    left(p_notes, 2000),
    v_xp_gain,
    v_counts_as_action
  )
  returning id into v_session_id;

  select xp into v_old_xp
  from public.stats
  where user_id = v_user_id and stat_type = 'discipline';

  v_old_level := public.level_from_xp(v_old_xp);
  v_old_char_level := public.character_level_for_user(v_user_id);
  v_old_rank := public.rank_from_level(v_old_char_level);
  v_new_xp := v_old_xp;

  if v_xp_gain > 0 then
    update public.stats
    set xp = xp + v_xp_gain
    where user_id = v_user_id and stat_type = 'discipline'
    returning xp into v_new_xp;

    insert into public.xp_events (user_id, stat_type, amount, source_type, source_id)
    values (v_user_id, 'discipline', v_xp_gain, 'study', v_session_id);

    select * into v_existing from public.subject_ranks
    where user_id = v_user_id and lower(subject_name) = lower(v_subject);

    if found then
      select * into v_promo from public.advance_ladder(
        v_existing.tier, v_existing.division, v_existing.lp, v_lp_gain
      );

      update public.subject_ranks
      set tier = v_promo.new_tier,
          division = v_promo.new_division,
          lp = v_promo.new_lp,
          total_hours = total_hours + (v_duration / 60.0),
          updated_at = now()
      where id = v_existing.id;

      if v_promo.promoted then
        v_promotion := jsonb_build_object(
          'name', v_existing.subject_name,
          'tier', v_promo.new_tier,
          'division', v_promo.new_division
        );
      end if;
    else
      select * into v_promo from public.advance_ladder('Wood', 3::smallint, 0, v_lp_gain);
      insert into public.subject_ranks (user_id, subject_name, tier, division, lp, total_hours)
      values (
        v_user_id, v_subject, v_promo.new_tier, v_promo.new_division, v_promo.new_lp, v_duration / 60.0
      );
      if v_promo.promoted then
        v_promotion := jsonb_build_object(
          'name', v_subject,
          'tier', v_promo.new_tier,
          'division', v_promo.new_division
        );
      end if;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object('title', title, 'icon', icon)), '[]'::jsonb)
    into v_new_achievements
    from public.check_and_unlock_achievements(v_user_id);
  end if;

  v_new_level := public.level_from_xp(v_new_xp);
  v_new_char_level := public.character_level_for_user(v_user_id);
  v_new_rank := public.rank_from_level(v_new_char_level);

  v_response := jsonb_build_object(
    'sessionId', v_session_id,
    'xpGained', v_xp_gain,
    'statType', 'discipline',
    'newStatLevel', v_new_level,
    'leveledUp', v_new_level > v_old_level,
    'newCharacterLevel', v_new_char_level,
    'rankChanged', v_new_rank <> v_old_rank,
    'newRank', v_new_rank,
    'promotion', v_promotion,
    'newAchievements', v_new_achievements
  );

  if v_req_key is not null then
    insert into public.progression_idempotency (user_id, rpc_name, request_key, response_payload)
    values (v_user_id, 'add_study_session', v_req_key, v_response)
    on conflict (user_id, rpc_name, request_key) do nothing;
  end if;

  return v_response;
end;
$$;

-- Safe non-destructive undo within 15 minutes (compensating adjustment event; never deletes xp_events)
create or replace function public.archive_recent_workout(p_workout_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_workout public.workouts%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_workout
  from public.workouts
  where id = p_workout_id and user_id = v_user_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Workout not found';
  end if;

  if v_workout.created_at < now() - interval '15 minutes' then
    raise exception 'Workouts older than 15 minutes are permanently locked';
  end if;

  update public.workouts
  set deleted_at = now()
  where id = p_workout_id;

  if v_workout.xp_awarded > 0 then
    update public.stats
    set xp = greatest(0, xp - v_workout.xp_awarded)
    where user_id = v_user_id and stat_type = 'strength';

    insert into public.xp_events (user_id, stat_type, amount, source_type, source_id)
    values (v_user_id, 'strength', -v_workout.xp_awarded, 'adjustment', p_workout_id);
  end if;

  return jsonb_build_object(
    'archived', true,
    'workoutId', p_workout_id,
    'xpReversed', v_workout.xp_awarded
  );
end;
$$;

create or replace function public.archive_recent_study_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.study_sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_session
  from public.study_sessions
  where id = p_session_id and user_id = v_user_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Study session not found';
  end if;

  if v_session.created_at < now() - interval '15 minutes' then
    raise exception 'Study sessions older than 15 minutes are permanently locked';
  end if;

  update public.study_sessions
  set deleted_at = now()
  where id = p_session_id;

  if v_session.xp_awarded > 0 then
    update public.stats
    set xp = greatest(0, xp - v_session.xp_awarded)
    where user_id = v_user_id and stat_type = 'discipline';

    insert into public.xp_events (user_id, stat_type, amount, source_type, source_id)
    values (v_user_id, 'discipline', -v_session.xp_awarded, 'adjustment', p_session_id);
  end if;

  return jsonb_build_object(
    'archived', true,
    'sessionId', p_session_id,
    'xpReversed', v_session.xp_awarded
  );
end;
$$;

-- ============================================================================
-- 6. Function Execute Privilege Hardening
-- ============================================================================

revoke all on function public.validate_iana_timezone(text) from public, anon;
grant execute on function public.validate_iana_timezone(text) to authenticated;

revoke all on function public.user_local_date(uuid, timestamptz) from public, anon;
grant execute on function public.user_local_date(uuid, timestamptz) to authenticated;

revoke all on function public.sync_user_timezone(text) from public, anon;
grant execute on function public.sync_user_timezone(text) to authenticated;

revoke all on function public.character_level_for_user(uuid) from public, anon;
grant execute on function public.character_level_for_user(uuid) to authenticated;

revoke all on function public.is_active_on(uuid, date) from public, anon;
grant execute on function public.is_active_on(uuid, date) to authenticated;

revoke all on function public.task_current_streak(uuid) from public, anon;
grant execute on function public.task_current_streak(uuid) to authenticated;

revoke all on function public.task_success_rate(uuid, integer) from public, anon;
grant execute on function public.task_success_rate(uuid, integer) to authenticated;

revoke all on function public.profile_current_streak(uuid) from public, anon;
grant execute on function public.profile_current_streak(uuid) to authenticated;

revoke all on function public.profile_longest_streak(uuid) from public, anon;
grant execute on function public.profile_longest_streak(uuid) to authenticated;

revoke all on function public.check_and_unlock_achievements(uuid) from public, anon;
grant execute on function public.check_and_unlock_achievements(uuid) to authenticated;

revoke all on function public.xp_growth_weekly(integer) from public, anon;
grant execute on function public.xp_growth_weekly(integer) to authenticated;

revoke all on function public.workout_frequency_weekly(integer) from public, anon;
grant execute on function public.workout_frequency_weekly(integer) to authenticated;

revoke all on function public.habit_consistency_by_weekday(integer) from public, anon;
grant execute on function public.habit_consistency_by_weekday(integer) to authenticated;

revoke all on function public.create_task(text, text, text, text) from public, anon;
grant execute on function public.create_task(text, text, text, text) to authenticated;

revoke all on function public.deactivate_task(uuid) from public, anon;
grant execute on function public.deactivate_task(uuid) to authenticated;

revoke all on function public.complete_task(uuid, text, text) from public, anon;
grant execute on function public.complete_task(uuid, text, text) to authenticated;

revoke all on function public.add_workout(text, integer, jsonb, text, text) from public, anon;
grant execute on function public.add_workout(text, integer, jsonb, text, text) to authenticated;

revoke all on function public.add_study_session(text, integer, text[], text, text, text) from public, anon;
grant execute on function public.add_study_session(text, integer, text[], text, text, text) to authenticated;

revoke all on function public.archive_recent_workout(uuid) from public, anon;
grant execute on function public.archive_recent_workout(uuid) to authenticated;

revoke all on function public.archive_recent_study_session(uuid) from public, anon;
grant execute on function public.archive_recent_study_session(uuid) to authenticated;
