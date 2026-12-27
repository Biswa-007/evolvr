# Supabase Migration Notes — Pixel RPG Redesign

> **Current deployment status:** `supabase/migrations/0011_daily_presence.sql` exists **locally in the repository only**. It has **NOT** been pushed or applied to any local or production Supabase database (`supabase/config.toml` is absent and no Supabase CLI binary is installed in the workspace). Client readers (`src/lib/supabase/journey.ts` and `src/lib/supabase/presence.ts`) degrade gracefully until `0011` is applied.

---

## 1. Non-Destructive Audit of `0011_daily_presence.sql`

Reviewed against `0001_ladder_tiers.sql` through `0010_task_xp_integrity.sql` and `EVOLVR_CLAUDE_ANTIGRAVITY_HANDOFF/docs/06_DATA_MODEL_AND_MIGRATION_RULES.md`:

| Check | Status | Details |
|---|---|---|
| Schema & types | Pass | `public.daily_presence` defines `id uuid primary key default gen_random_uuid()` (relies on `pgcrypto` enabled in `0001_ladder_tiers.sql` and built-in PG13+ `gen_random_uuid()`), `user_id uuid not null references auth.users(id) on delete cascade`, `presence_date date not null`, `timezone text not null default 'UTC'`, `created_at timestamptz not null default now()`, and `unique (user_id, presence_date)`. |
| Index coverage | Pass | `idx_daily_presence_user_date on public.daily_presence(user_id, presence_date desc)` supports chronological user queries and streak scans. |
| RLS policies & grants | Pass | `alter table public.daily_presence enable row level security;` with `daily_presence_select_own` (`to authenticated`, `auth.uid() = user_id`). Direct `INSERT`/`UPDATE`/`DELETE` are revoked on `public.daily_presence`; all writes must go through `record_daily_presence()` so clients cannot backdate presence rows. |
| `SECURITY DEFINER` & `search_path` | Pass | `public.record_daily_presence(p_timezone text default 'UTC')` uses `security definer set search_path = public, pg_temp`, schema-qualifies `public.daily_presence` and `pg_catalog.pg_timezone_names`, and explicitly requires `auth.uid() is not null`. |
| Execute privileges | Pass | Explicitly revokes `ALL` from `public` and `anon`, and grants `EXECUTE` solely to `authenticated`. |
| Idempotency (DDL & RPC) | Pass | DDL uses `if not exists` / `drop policy if exists` / `create or replace function`. RPC uses `on conflict (user_id, presence_date) do nothing` so opening the app multiple times in a day creates at most one row. |
| Zero XP / streak isolation | Pass | Writes strictly to `public.daily_presence`; never writes to `stats`, `xp_events`, `task_logs`, `workouts`, or `study_sessions`. |
| Timezone validation | Pass | Validates `nullif(trim(p_timezone), '')` against `pg_catalog.pg_timezone_names` and falls back to `'UTC'` via `coalesce(v_tz, 'UTC')`, ensuring blank, null, or unrecognized timezone strings never raise a PostgreSQL timezone error (`22023`). |

---

## 2. Verification Checklist (After Applying `0011` in Dev / Staging)

Before applying to production, test against a development/staging Supabase project (or `supabase db push --dry-run` once linked):

1. **Pre-apply schema check:**
   ```sql
   select to_regclass('public.daily_presence') as existing_table;
   select proname from pg_proc where pronamespace = 'public'::regnamespace and proname = 'record_daily_presence';
   ```
2. **Apply `0011_daily_presence.sql`** via `supabase db push` or Supabase Dashboard SQL Editor.
3. **Post-apply verification:**
   - Confirm table, index, and RLS:
     ```sql
     select relrowsecurity from pg_class where oid = 'public.daily_presence'::regclass;
     select policyname, cmd from pg_policies where schemaname = 'public' and tablename = 'daily_presence';
     ```
   - Confirm function privileges (`anon` must have `false`, `authenticated` must have `true`):
     ```sql
     select
       has_function_privilege('anon', 'public.record_daily_presence(text)', 'execute') as anon_exec,
       has_function_privilege('authenticated', 'public.record_daily_presence(text)', 'execute') as auth_exec;
     ```
   - Confirm idempotency and blank/invalid timezone fallback as an authenticated user (should insert 1 row, keep `timezone = 'UTC'`, raise no error on `'Invalid/Zone'`, and leave `xp_events` count unchanged):
     ```sql
     select public.record_daily_presence('');
     select public.record_daily_presence('   ');
     select public.record_daily_presence('Invalid/Zone');
     select count(*) from public.daily_presence where user_id = auth.uid(); -- expect 1 for today
     ```
   - Confirm RLS isolation: authenticated user B cannot `select` or `insert` rows with user A's `user_id`.

---

## 3. Rollback SQL for `0011_daily_presence.sql`

If `0011_daily_presence.sql` must be reverted in a staging/production environment:

```sql
begin;

revoke execute on function public.record_daily_presence(text) from authenticated;
drop function if exists public.record_daily_presence(text);

drop policy if exists "daily_presence_select_own" on public.daily_presence;

drop index if exists public.idx_daily_presence_user_date;
drop table if exists public.daily_presence;

commit;
```

---

## 4. Deferred Additive Core-Attribute Migration Plan (`0012+`)

No schema changes for the new 5 core RPG attributes (`strength`, `endurance`, `dexterity`, `intellect`, `discipline`) are shipped in Phase 1. Client-side pure math and split planning live in `src/lib/core-attributes.ts` without modifying legacy `stats` (`strength`, `discipline`, `endurance`, `physique`, `recovery`) or `xp_events`.

When ready to implement the additive core-attribute backend in a future migration (`0012_core_attributes.sql` or later):

1. **Preserve legacy data untouched:** Do **not** rename, drop, or backfill legacy `physique` or `recovery` rows into `dexterity` / `intellect`.
2. **Additive ledger (`public.core_attribute_xp_events`):**
   - `id uuid primary key default gen_random_uuid()`
   - `user_id uuid not null references auth.users(id) on delete cascade`
   - `event_key text not null` (deterministic idempotency key per user + source action)
   - `source_kind text not null check (source_kind in ('task', 'habit', 'workout', 'study', 'run', 'walk', 'cycle', 'sport', 'focus', 'other'))`
   - `source_id uuid`
   - `attribute_key text not null check (attribute_key in ('strength', 'endurance', 'dexterity', 'intellect', 'discipline'))`
   - `xp_amount integer not null check (xp_amount > 0)`
   - `created_at timestamptz not null default now()`
   - `unique (user_id, event_key, attribute_key)`
   - Enable RLS (`select` own rows only; inserts performed strictly via server-side `SECURITY DEFINER` or invoker-scoped RPCs with `search_path = public`).
3. **Optional aggregate table (`public.core_attributes`):**
   - Seed `0` XP for all 5 keys on `handle_new_user()` and initialize existing users to `0` XP (never fabricate historical XP).
   - Update only inside the same transaction as `core_attribute_xp_events` inserts, alongside a reconciliation view/check (`sum(xp_amount) = aggregate.xp`).
4. **Task & activity integration:**
   - Add nullable `core_attribute_key text check (core_attribute_key in (...))` to `public.tasks` while retaining `stat_type` during the compatibility transition.
   - Mirror `allocateCoreAttributeXp()` (largest-remainder integer split) and the quadratic dual-curve formulas (`coreGlobalXpForNextLevel(level) = round(100 + 35 * d + 1.5 * d^2)`, `coreAttributeXpForNextLevel(level) = round(60 + 20 * d + 0.8 * d^2)`, where `d = level - 1`) in SQL functions (see `0013_core_attributes_ledger.sql`) so client display and PostgreSQL remain in lockstep.
5. **Activity expansion (`0013+`):**
   - Add dedicated tables/RPCs for cardio (`run` / `walk` / `cycle`), sports (`sport` -> 70% DEX / 30% END), and weekly user-configured targets (`weekly_targets`), computing progress strictly from recorded database rows.
