# EVOLVR — Phase 4B Supabase Staging Migration & Verification Report

> [!NOTE]
> **Historical Snapshot (Redacted for Public Visibility):** This report documents the Phase 4B staging migration application (`0001`–`0012`). Private project references, URLs, hostnames, and local absolute paths have been redacted. For the reconciled current pre-PR release status, see [`docs/release/PRE_PR_FINAL_AUDIT.md`](../release/PRE_PR_FINAL_AUDIT.md).

**Date:** 2026-11-12  
**Target Project:** `evolvr-staging`  
**Project Reference:** `<STAGING_PROJECT_REF>`  
**Project URL:** `https://<STAGING_PROJECT_REF>.supabase.co`  
**Database Host:** `db.<STAGING_PROJECT_REF>.supabase.co` (PostgreSQL `17.11.0.019`, Region: `ap-southeast-1`)  
**Workspace:** Windows staging workspace  
**Branch:** `staging/phase4b-verification`  
**Supabase CLI:** `supabase 3.1.0`  
**Status:** **MIGRATIONS 0001–0012 SUCCESSFULLY APPLIED & VERIFIED ON STAGING**

---

## 1. Safety Checks & Project Isolation

Before applying migrations, all safety checks were confirmed:
1. Current directory verified: `<STAGING_WORKSPACE>`.
2. Git branch: `staging/phase4b-verification`, untracked files limited to staging-only `supabase/.gitignore` and `supabase/config.toml`.
3. Supabase CLI version verified: `3.1.0`.
4. Staging project identity verified: `evolvr-staging` (`<STAGING_PROJECT_REF>`, `ap-southeast-1`, `ACTIVE_HEALTHY`).
5. Production project confirmed untouched:
   - Production project reference: `<PRODUCTION_PROJECT_REF>` (`evolr`, `ap-south-1`).
   - Production worktree `<PRODUCTION_WORKSPACE>` remains on `redesign/pixel-rpg-v1` at `64790eb`.
   - Production `.env.local` retains `https://<PRODUCTION_PROJECT_REF>.supabase.co`.
   - Zero operations or commands targeted `<PRODUCTION_PROJECT_REF>`.

---

## 2. Migration Application Record

Approved command executed:
```bash
npx supabase@3.1.0 db push --remote=<STAGING_PROJECT_REF> --yes
```

**Verbatim Execution Log:**
```
Target: project evolvr-staging (<STAGING_PROJECT_REF>) · production
Initialising login role...
Confirmed by --yes: Apply 12 migrations on project evolvr-staging (<STAGING_PROJECT_REF>) · production
Applying migration 0001_ladder_tiers.sql...
Applying migration 0002_tables.sql...
Applying migration 0003_math_functions.sql...
Applying migration 0004_streaks.sql...
Applying migration 0005_rls.sql...
Applying migration 0006_triggers_and_seed.sql...
Applying migration 0007_rpc_functions.sql...
Applying migration 0008_ranking_overhaul.sql...
Applying migration 0009_analytics.sql...
Applying migration 0010_task_xp_integrity.sql...
Applying migration 0011_daily_presence.sql...
Applying migration 0012_security_timezone_hardening.sql...
{"upToDate":false,"dryRun":false,"migrations":["0001_ladder_tiers.sql","0002_tables.sql","0003_math_functions.sql","0004_streaks.sql","0005_rls.sql","0006_triggers_and_seed.sql","0007_rpc_functions.sql","0008_ranking_overhaul.sql","0009_analytics.sql","0010_task_xp_integrity.sql","0011_daily_presence.sql","0012_security_timezone_hardening.sql"],"seeds":[],"roles":[],"message":"Finished supabase db push.","target":{"kind":"linked","project_ref":"<STAGING_PROJECT_REF>","project_name":"evolvr-staging","environment":"production"}}
```
Exit code: `0`. All 12 migrations applied cleanly in exact numerical order without errors or rollbacks.

---

## 3. Remote Migration History Verification

Command executed:
```bash
npx supabase@3.1.0 migration list --remote=<STAGING_PROJECT_REF>
```

**Remote Status Output:**
```json
{"migrations":[
  {"local":"0001","remote":"0001","time":"0001"},
  {"local":"0002","remote":"0002","time":"0002"},
  {"local":"0003","remote":"0003","time":"0003"},
  {"local":"0004","remote":"0004","time":"0004"},
  {"local":"0005","remote":"0005","time":"0005"},
  {"local":"0006","remote":"0006","time":"0006"},
  {"local":"0007","remote":"0007","time":"0007"},
  {"local":"0008","remote":"0008","time":"0008"},
  {"local":"0009","remote":"0009","time":"0009"},
  {"local":"0010","remote":"0010","time":"0010"},
  {"local":"0011","remote":"0011","time":"0011"},
  {"local":"0012","remote":"0012","time":"0012"}
],"message":"Migrations listed","target":{"kind":"linked","project_ref":"<STAGING_PROJECT_REF>","project_name":"evolvr-staging"}}
```
All versions `0001` through `0012` are recorded as applied on remote `<STAGING_PROJECT_REF>`.

---

## 4. Live PostgreSQL Object & Privilege Verification (`<STAGING_PROJECT_REF>`)

Verified using read-only SQL queries (`npx supabase db query --remote=<STAGING_PROJECT_REF> --read-only ...`):

### 4.1 Tables & Additive Columns
- **16 Public Tables:** `achievements`, `daily_presence`, `exercise_ranks`, `ladder_tiers`, `personal_records`, `profiles`, `progression_idempotency`, `stats`, `study_sessions`, `subject_ranks`, `task_logs`, `tasks`, `user_achievements`, `workout_exercises`, `workouts`, `xp_events`.
- **Additive Columns Verified:**
  - `tasks.completed_at` (`timestamp with time zone`)
  - `workouts.xp_awarded` (`integer`), `workouts.counts_as_action` (`boolean`), `workouts.deleted_at` (`timestamp with time zone`)
  - `study_sessions.xp_awarded` (`integer`), `study_sessions.counts_as_action` (`boolean`), `study_sessions.deleted_at` (`timestamp with time zone`)
  - `daily_presence` (`id`, `user_id`, `presence_date`, `timezone`, `created_at`)
  - `progression_idempotency` (`user_id`, `rpc_name`, `request_key`, `response_payload`, `created_at`)

### 4.2 Row-Level Security Policies
Active policies in `pg_policies` for `public`:
- `achievements`: `achievements_select_all` (SELECT)
- `daily_presence`: `daily_presence_select_own` (SELECT, `auth.uid() = user_id`)
- `exercise_ranks`: `exercise_ranks_select_own` (SELECT)
- `ladder_tiers`: `ladder_tiers_select_all` (SELECT)
- `personal_records`: `personal_records_select_own` (SELECT)
- `profiles`: `profiles_select_own` (SELECT), `profiles_update_own` (UPDATE, `auth.uid() = id`)
- `progression_idempotency`: RLS enabled, zero client policies (completely inaccessible to clients)
- `stats`: `stats_select_own` (SELECT)
- `study_sessions`: `study_sessions_select_own` (SELECT, `deleted_at is null`)
- `subject_ranks`: `subject_ranks_select_own` (SELECT)
- `task_logs`: `task_logs_select_own` (SELECT)
- `tasks`: `tasks_select_own` (SELECT)
- `user_achievements`: `user_achievements_select_own` (SELECT)
- `workout_exercises`: `workout_exercises_select_own` (SELECT, `workout.deleted_at is null`)
- `workouts`: `workouts_select_own` (SELECT, `deleted_at is null`)
- `xp_events`: `xp_events_select_own` (SELECT)
*All legacy `0005` INSERT, UPDATE, and DELETE policies on progression/activity tables have been dropped.*

### 4.3 Effective Table & Column Privileges
Verified via `has_table_privilege()`:
- `anon`: `SELECT = false`, `INSERT = false`, `UPDATE = false`, `DELETE = false` across all tables.
- `authenticated`:
  - `INSERT = false`, `UPDATE = false`, `DELETE = false` across all tables.
  - `SELECT = true` on user-accessible tables; `SELECT = false` on `progression_idempotency`.
- `profiles` column grants via `has_column_privilege('authenticated', ...)`:
  - `id`: `SELECT = true`, `UPDATE = false`
  - `display_name`: `SELECT = true`, `UPDATE = true`
  - `timezone`: `SELECT = true`, `UPDATE = true`
  - `created_at`: `SELECT = true`, `UPDATE = false`

### 4.4 SECURITY DEFINER Functions & Execute Grants
Verified via `pg_proc` across all 20 RPCs:
- **Owner:** `postgres` on all 20 functions.
- **`SECURITY DEFINER`:** `true` on all authoritative write, streak, and analytics RPCs (`validate_iana_timezone` is stable utility, `false`).
- **`search_path` pinned:** Explicitly set (`public, pg_catalog, pg_temp` or `public, pg_temp`) on all 20 functions.
- **Function privileges:** `has_function_privilege('anon', oid, 'execute') = false` and `has_function_privilege('authenticated', oid, 'execute') = true` on all 20 functions.

### 4.5 Triggers & Constraints
- `on_auth_user_created` trigger on `auth.users` calls `public.handle_new_user()` (seeds profile, stats, tasks).
- `trg_profiles_normalize_timezone` on `public.profiles` calls `public.normalize_profile_timezone_before_write()` (normalizes timezone to IANA / UTC).
- Constraints:
  - `daily_presence_user_id_presence_date_key` (unique constraint)
  - `progression_idempotency_pkey` (primary key on `user_id, rpc_name, request_key`)
  - `tasks_xp_reward_matches_difficulty` (check constraint)

---

## 5. Next Steps: Authenticated Staging Testing

The staging database is fully prepared and hardened.
Next phase will execute authenticated security and application testing using ordinary test accounts created via staging Supabase Auth (`<STAGING_PROJECT_REF>`):
1. Create ordinary test accounts User A and User B.
2. Verify direct PostgREST DML exploit blocking under real JWT tokens.
3. Verify legitimate application operations (task, workout, study logging, undo, and streak tracking).
4. Verify multi-connection idempotency and timezone handling.
