-- 0013_core_attributes_ledger.sql
-- Additive canonical five-attribute ledger (STR / END / DEX / INT / DIS)
-- per docs/architecture/CORE_ATTRIBUTE_MODEL.md & PROGRESSION_MIGRATION_PLAN.md.
--
-- Strictly NON-DESTRUCTIVE:
--   - Legacy public.stats and public.xp_events remain intact and queryable forever.
--   - physique & recovery are NEVER silently converted to dexterity or intellect.
--   - Provenance-verified study XP (source_type = 'study') splits deterministically 80% INT / 20% DIS.
--
-- NOTE: Tested locally against disposable Postgres/PGlite. Do NOT apply remotely
-- without explicit approval for the dedicated staging project (<STAGING_PROJECT_REF>).

-- 1. Canonical five-attribute aggregate table
create table if not exists public.core_attributes (
  user_id uuid not null references auth.users(id) on delete cascade,
  attribute_key text not null check (
    attribute_key in ('strength', 'endurance', 'dexterity', 'intellect', 'discipline')
  ),
  xp integer not null default 0 check (xp >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, attribute_key)
);

-- 2. Append-only immutable canonical XP ledger
create table if not exists public.core_attribute_xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null,
  source_kind text not null check (
    source_kind in ('task', 'habit', 'workout', 'run', 'walk', 'cycle', 'sport', 'study', 'reading', 'mobility', 'legacy_seed', 'reversal')
  ),
  source_id uuid,
  attribute_key text not null check (
    attribute_key in ('strength', 'endurance', 'dexterity', 'intellect', 'discipline')
  ),
  xp_amount integer not null check (xp_amount <> 0),
  event_date_local date not null,
  occurred_at timestamptz not null default now(),
  unique (user_id, event_key, attribute_key)
);

create index if not exists idx_core_attr_events_user_date
  on public.core_attribute_xp_events (user_id, event_date_local desc);

create index if not exists idx_core_attr_events_user_attr
  on public.core_attribute_xp_events (user_id, attribute_key, occurred_at desc);

-- 3. Cumulative daily snapshots for O(1) 30-day Build Sigil comparisons
create table if not exists public.daily_attribute_snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  snapshot_date date not null,
  str_xp integer not null default 0 check (str_xp >= 0),
  end_xp integer not null default 0 check (end_xp >= 0),
  dex_xp integer not null default 0 check (dex_xp >= 0),
  int_xp integer not null default 0 check (int_xp >= 0),
  dis_xp integer not null default 0 check (dis_xp >= 0),
  primary key (user_id, snapshot_date)
);

-- 4. Row-Level Security (strictly SELECT-only for clients)
alter table public.core_attributes enable row level security;
alter table public.core_attribute_xp_events enable row level security;
alter table public.daily_attribute_snapshots enable row level security;

drop policy if exists "core_attributes_select_own" on public.core_attributes;
create policy "core_attributes_select_own"
  on public.core_attributes for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "core_attr_events_select_own" on public.core_attribute_xp_events;
create policy "core_attr_events_select_own"
  on public.core_attribute_xp_events for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "daily_attr_snapshots_select_own" on public.daily_attribute_snapshots;
create policy "daily_attr_snapshots_select_own"
  on public.daily_attribute_snapshots for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.core_attributes from public, anon, authenticated;
grant select on table public.core_attributes to authenticated;

revoke all on table public.core_attribute_xp_events from public, anon, authenticated;
grant select on table public.core_attribute_xp_events to authenticated;

revoke all on table public.daily_attribute_snapshots from public, anon, authenticated;
grant select on table public.daily_attribute_snapshots to authenticated;

-- 5. Dual-Curve Progression Math (matching src/lib/core-attributes.ts & LEVEL_AND_RANK_DESIGN.md)
create or replace function public.core_attribute_xp_for_level(p_level integer)
returns integer
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_d integer;
begin
  if p_level is null or p_level < 1 then
    raise exception 'level must be an integer >= 1';
  end if;
  v_d := p_level - 1;
  return round(60 + 20 * v_d + 0.8 * v_d * v_d)::integer;
end;
$$;

create or replace function public.core_global_xp_for_level(p_level integer)
returns integer
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_d integer;
begin
  if p_level is null or p_level < 1 then
    raise exception 'level must be an integer >= 1';
  end if;
  v_d := p_level - 1;
  return round(100 + 35 * v_d + 1.5 * v_d * v_d)::integer;
end;
$$;

-- 6. Read-only Legacy Archive summary for preserved physique & recovery XP
create or replace function public.get_legacy_build_summary()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_physique integer := 0;
  v_recovery integer := 0;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select coalesce(xp, 0) into v_physique
  from public.stats
  where user_id = v_user_id and stat_type = 'physique';

  select coalesce(xp, 0) into v_recovery
  from public.stats
  where user_id = v_user_id and stat_type = 'recovery';

  return jsonb_build_object(
    'physique', coalesce(v_physique, 0),
    'recovery', coalesce(v_recovery, 0)
  );
end;
$$;

revoke all on function public.core_attribute_xp_for_level(integer) from public, anon;
grant execute on function public.core_attribute_xp_for_level(integer) to authenticated;

revoke all on function public.core_global_xp_for_level(integer) from public, anon;
grant execute on function public.core_global_xp_for_level(integer) to authenticated;

revoke all on function public.get_legacy_build_summary() from public, anon;
grant execute on function public.get_legacy_build_summary() to authenticated;

-- 7. Idempotent provenance-verified backfill helper (service_role / migration owner only)
create or replace function public.backfill_core_attributes_from_legacy(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event record;
  v_abs_amount bigint;
  v_sign integer;
  v_int_xp bigint;
  v_dis_xp bigint;
  v_source_kind text;
  v_local_date date;
  v_is_verified_study_reversal boolean;
  v_is_verified_discipline_task_reversal boolean;
  v_is_verified_direct_reversal boolean;
  v_inserted_count integer := 0;
  v_skipped_unverified integer := 0;
begin
  if p_user_id is null then
    raise exception 'p_user_id is required';
  end if;

  -- Ensure all 5 canonical rows exist
  insert into public.core_attributes (user_id, attribute_key, xp)
  select p_user_id, k, 0
  from unnest(array['strength', 'endurance', 'dexterity', 'intellect', 'discipline']) as k
  on conflict (user_id, attribute_key) do nothing;

  for v_event in
    select id, stat_type, amount, source_type, source_id, created_at
    from public.xp_events
    where user_id = p_user_id and amount <> 0
    order by created_at asc, id asc
  loop
    v_abs_amount := abs(v_event.amount::bigint);
    v_sign := case when v_event.amount < 0 then -1 else 1 end;
    v_source_kind := case when v_event.amount < 0 then 'reversal' else 'legacy_seed' end;
    v_local_date := public.user_local_date(p_user_id, v_event.created_at);

    -- Legacy physique and recovery are intentionally SKIPPED (preserved in Legacy Archive).
    if v_event.stat_type in ('physique', 'recovery') then
      continue;
    end if;

    -- Unverifiable adjustments (positive or missing verifiable origin) must NEVER be guessed.
    if v_event.source_type = 'adjustment' then
      if v_event.amount > 0 or v_event.source_id is null then
        v_skipped_unverified := v_skipped_unverified + 1;
        continue;
      end if;

      if v_event.stat_type = 'discipline' then
        select exists (
          select 1
          from public.xp_events orig
          where orig.user_id = p_user_id
            and orig.stat_type = 'discipline'
            and orig.source_type = 'study'
            and orig.source_id = v_event.source_id
            and orig.amount > 0
        ) into v_is_verified_study_reversal;

        if v_is_verified_study_reversal then
          -- Exact bigint Hamilton split: 80% INT / 20% DIS (signed inverse of study allocation)
          v_int_xp := (v_abs_amount * 80) / 100;
          v_dis_xp := (v_abs_amount * 20) / 100;
          if (v_int_xp + v_dis_xp) < v_abs_amount then
            if ((v_abs_amount * 80) % 100) > ((v_abs_amount * 20) % 100) then
              v_int_xp := v_int_xp + 1;
            else
              v_dis_xp := v_dis_xp + 1;
            end if;
          end if;

          if v_int_xp > 0 then
            insert into public.core_attribute_xp_events
              (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
            values
              (p_user_id, 'legacy:' || v_event.id::text, 'reversal', v_event.source_id, 'intellect', (v_sign * v_int_xp)::integer, v_local_date, v_event.created_at)
            on conflict (user_id, event_key, attribute_key) do nothing;
            if found then v_inserted_count := v_inserted_count + 1; end if;
          end if;

          if v_dis_xp > 0 then
            insert into public.core_attribute_xp_events
              (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
            values
              (p_user_id, 'legacy:' || v_event.id::text, 'reversal', v_event.source_id, 'discipline', (v_sign * v_dis_xp)::integer, v_local_date, v_event.created_at)
            on conflict (user_id, event_key, attribute_key) do nothing;
            if found then v_inserted_count := v_inserted_count + 1; end if;
          end if;
          continue;
        end if;

        select exists (
          select 1
          from public.xp_events orig
          where orig.user_id = p_user_id
            and orig.stat_type = 'discipline'
            and orig.source_type = 'task'
            and orig.source_id = v_event.source_id
            and orig.amount > 0
        ) into v_is_verified_discipline_task_reversal;

        if v_is_verified_discipline_task_reversal then
          insert into public.core_attribute_xp_events
            (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
          values
            (p_user_id, 'legacy:' || v_event.id::text, 'reversal', v_event.source_id, 'discipline', (v_sign * v_abs_amount)::integer, v_local_date, v_event.created_at)
          on conflict (user_id, event_key, attribute_key) do nothing;
          if found then v_inserted_count := v_inserted_count + 1; end if;
          continue;
        end if;

        v_skipped_unverified := v_skipped_unverified + 1;
        continue;

      elsif v_event.stat_type in ('strength', 'endurance') then
        select exists (
          select 1
          from public.xp_events orig
          where orig.user_id = p_user_id
            and orig.stat_type = v_event.stat_type
            and orig.source_type in ('workout', 'task')
            and orig.source_id = v_event.source_id
            and orig.amount > 0
        ) into v_is_verified_direct_reversal;

        if v_is_verified_direct_reversal then
          insert into public.core_attribute_xp_events
            (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
          values
            (p_user_id, 'legacy:' || v_event.id::text, 'reversal', v_event.source_id, v_event.stat_type, (v_sign * v_abs_amount)::integer, v_local_date, v_event.created_at)
          on conflict (user_id, event_key, attribute_key) do nothing;
          if found then v_inserted_count := v_inserted_count + 1; end if;
          continue;
        end if;

        v_skipped_unverified := v_skipped_unverified + 1;
        continue;
      else
        v_skipped_unverified := v_skipped_unverified + 1;
        continue;
      end if;
    end if;

    -- Non-adjustment events with explicit legacy provenance
    if v_event.stat_type = 'strength' then
      insert into public.core_attribute_xp_events
        (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
      values
        (p_user_id, 'legacy:' || v_event.id::text, v_source_kind, v_event.source_id, 'strength', (v_sign * v_abs_amount)::integer, v_local_date, v_event.created_at)
      on conflict (user_id, event_key, attribute_key) do nothing;
      if found then v_inserted_count := v_inserted_count + 1; end if;

    elsif v_event.stat_type = 'endurance' then
      insert into public.core_attribute_xp_events
        (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
      values
        (p_user_id, 'legacy:' || v_event.id::text, v_source_kind, v_event.source_id, 'endurance', (v_sign * v_abs_amount)::integer, v_local_date, v_event.created_at)
      on conflict (user_id, event_key, attribute_key) do nothing;
      if found then v_inserted_count := v_inserted_count + 1; end if;

    elsif v_event.stat_type = 'discipline' and v_event.source_type = 'study' then
      -- Exact bigint Hamilton split: 80% INT / 20% DIS (zero floating-point drift, signed sum strictly equals v_event.amount)
      v_int_xp := (v_abs_amount * 80) / 100;
      v_dis_xp := (v_abs_amount * 20) / 100;
      if (v_int_xp + v_dis_xp) < v_abs_amount then
        if ((v_abs_amount * 80) % 100) > ((v_abs_amount * 20) % 100) then
          v_int_xp := v_int_xp + 1;
        else
          v_dis_xp := v_dis_xp + 1;
        end if;
      end if;

      if v_int_xp > 0 then
        insert into public.core_attribute_xp_events
          (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
        values
          (p_user_id, 'legacy:' || v_event.id::text, v_source_kind, v_event.source_id, 'intellect', (v_sign * v_int_xp)::integer, v_local_date, v_event.created_at)
        on conflict (user_id, event_key, attribute_key) do nothing;
        if found then v_inserted_count := v_inserted_count + 1; end if;
      end if;

      if v_dis_xp > 0 then
        insert into public.core_attribute_xp_events
          (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
        values
          (p_user_id, 'legacy:' || v_event.id::text, v_source_kind, v_event.source_id, 'discipline', (v_sign * v_dis_xp)::integer, v_local_date, v_event.created_at)
        on conflict (user_id, event_key, attribute_key) do nothing;
        if found then v_inserted_count := v_inserted_count + 1; end if;
      end if;

    elsif v_event.stat_type = 'discipline' then
      insert into public.core_attribute_xp_events
        (user_id, event_key, source_kind, source_id, attribute_key, xp_amount, event_date_local, occurred_at)
      values
        (p_user_id, 'legacy:' || v_event.id::text, v_source_kind, v_event.source_id, 'discipline', (v_sign * v_abs_amount)::integer, v_local_date, v_event.created_at)
      on conflict (user_id, event_key, attribute_key) do nothing;
      if found then v_inserted_count := v_inserted_count + 1; end if;
    end if;
  end loop;

  -- Reconcile aggregates strictly from the append-only canonical ledger (clamped >= 0)
  update public.core_attributes ca
  set xp = greatest(0, coalesce((
    select sum(e.xp_amount)::bigint
    from public.core_attribute_xp_events e
    where e.user_id = p_user_id and e.attribute_key = ca.attribute_key
  ), 0))::integer,
  updated_at = now()
  where ca.user_id = p_user_id;

  -- Rebuild cumulative daily_attribute_snapshots deterministically from ledger dates
  delete from public.daily_attribute_snapshots where user_id = p_user_id;
  insert into public.daily_attribute_snapshots (user_id, snapshot_date, str_xp, end_xp, dex_xp, int_xp, dis_xp)
  with daily as (
    select
      event_date_local as d,
      coalesce(sum(xp_amount) filter (where attribute_key = 'strength'), 0)::bigint as s,
      coalesce(sum(xp_amount) filter (where attribute_key = 'endurance'), 0)::bigint as e,
      coalesce(sum(xp_amount) filter (where attribute_key = 'dexterity'), 0)::bigint as x,
      coalesce(sum(xp_amount) filter (where attribute_key = 'intellect'), 0)::bigint as i,
      coalesce(sum(xp_amount) filter (where attribute_key = 'discipline'), 0)::bigint as c
    from public.core_attribute_xp_events
    where user_id = p_user_id
    group by event_date_local
  )
  select
    p_user_id,
    d,
    greatest(0, sum(s) over (order by d))::integer,
    greatest(0, sum(e) over (order by d))::integer,
    greatest(0, sum(x) over (order by d))::integer,
    greatest(0, sum(i) over (order by d))::integer,
    greatest(0, sum(c) over (order by d))::integer
  from daily
  order by d;

  return jsonb_build_object(
    'userId', p_user_id,
    'insertedEvents', v_inserted_count,
    'skippedUnverifiedAdjustments', v_skipped_unverified
  );
end;
$$;

revoke all on function public.backfill_core_attributes_from_legacy(uuid) from public, anon, authenticated;

-- Explicitly grant execute only to Supabase's privileged service_role when present
-- (safe portable no-op in minimal Postgres/PGlite environments without service_role).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.backfill_core_attributes_from_legacy(uuid) to service_role;
  end if;
end;
$$;

-- Forward-recovery / rollback strategy:
--   Because 0013 is 100% additive and leaves public.stats + public.xp_events untouched:
--   1. If backfill logic needs correction, run a forward corrective migration (as DB owner
--      or service_role inside a single transaction) that deletes ONLY derived backfill rows
--      where `source_kind in ('legacy_seed', 'reversal') and event_key like 'legacy:%'` in
--      public.core_attribute_xp_events, re-runs public.backfill_core_attributes_from_legacy(user_id),
--      reconciles public.core_attributes aggregates (clamped >= 0), and rebuilds
--      public.daily_attribute_snapshots deterministically from the ledger.
--   2. Never delete or rewrite historical public.xp_events or public.stats rows.
--   3. Never count the same event_key twice — unique (user_id, event_key, attribute_key)
--      prevents duplicate entries across replays.
--   4. Unverifiable legacy adjustment rows (missing source_id, positive adjustment, or no
--      matching positive source event) are skipped rather than misclassified and reported
--      via `skippedUnverifiedAdjustments` in the backfill JSON receipt.

