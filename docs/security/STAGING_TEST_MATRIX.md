# EVOLVR — Phase 4B Staging Verification Test Matrix

> [!NOTE]
> **Historical Snapshot (Superseded for Live Auth Checks):** This matrix records the Phase 4B state immediately after applying migrations `0001`–`0012` to staging (before Phase 4C authenticated PostgREST/GoTrue checks were executed). Private project references have been redacted for public visibility. For the reconciled current release matrix, see [`docs/release/PRE_PR_FINAL_AUDIT.md`](../release/PRE_PR_FINAL_AUDIT.md).

**Branch:** `staging/phase4b-verification` (Windows staging workspace)  
**Staging Project:** `evolvr-staging` (`<STAGING_PROJECT_REF>`, Region: `ap-southeast-1`, PostgreSQL `17.11.0.019`)  
**Production Project:** `<PRODUCTION_PROJECT_REF>` (`ap-south-1` — **untouched**)  
**Migrations Status:** **0001–0012 APPLIED AND VERIFIED ON STAGING**

> **Status Key:**  
> - **PASS**: Observed passing after execution in that environment.  
> - **FAIL**: Failed verification.  
> - **NOT TESTED**: Not yet exercised (pending next step with live test accounts).  
> - **BLOCKED**: Halted by safety gate.

---

## 1. Migration Application & Schema Verification

| Area | Test / Check | Local (`PGlite`) | Live Supabase Staging (`<STAGING_PROJECT_REF>`) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Sequential apply `0001`–`0012` | Apply migrations 0001–0012 in order | **PASS** | **PASS** | Applied via `npx supabase@3.1.0 db push --remote=<STAGING_PROJECT_REF> --yes` |
| Remote migration history | `supabase migration list --remote=<STAGING_PROJECT_REF>` | **PASS** | **PASS** | All 12 recorded as applied (`local: 0001..0012`, `remote: 0001..0012`) |
| 16 Public tables existence | Verify public schema table catalog | **PASS** | **PASS** | Confirmed via `information_schema.tables` |
| Additive columns (`0011` + `0012`) | `tasks.completed_at`, `workouts.*`, `study_sessions.*`, `daily_presence`, `progression_idempotency` | **PASS** | **PASS** | Confirmed via `information_schema.columns` |
| Dropped permissive write policies | Ensure no `*_insert_own`, `*_update_own`, `*_delete_own` on progression tables | **PASS** | **PASS** | Confirmed via `pg_policies` |
| Table DML revocations | Direct INSERT/UPDATE/DELETE revoked from `anon` & `authenticated` | **PASS** | **PASS** | Confirmed via `has_table_privilege()` |
| Column-level update restriction | `profiles` update allowed on `(display_name, timezone)` only; `id` & `created_at` false | **PASS** | **PASS** | Confirmed via `has_column_privilege()` |
| `SECURITY DEFINER` RPC metadata | Owner `postgres`, `prosecdef = true`, pinned `search_path`, `anon_exec = false`, `auth_exec = true` | **PASS** | **PASS** | Confirmed on all 20 RPCs via `pg_proc` |
| Triggers & Constraints | `on_auth_user_created`, `trg_profiles_normalize_timezone`, unique & check constraints | **PASS** | **PASS** | Confirmed via `pg_trigger` & `pg_constraint` |

---

## 2. Security Model Testing (`User A`, `User B`, `Anon`)

| Test Case | Local (`PGlite`) | Live Staging (`PostgREST` / `GoTrue`) | Notes |
| :--- | :--- | :--- | :--- |
| User A direct `INSERT`/`UPDATE`/`DELETE` on `stats` | **PASS** | **NOT TESTED** | Next step: test with User A staging JWT |
| User A direct `INSERT`/`UPDATE`/`DELETE` on `xp_events` | **PASS** | **NOT TESTED** | Next step: test with User A staging JWT |
| User A direct `INSERT` on `tasks`, `task_logs`, `workouts`, `workout_exercises`, `study_sessions` | **PASS** | **NOT TESTED** | Next step: test with User A staging JWT |
| User A direct write to `exercise_ranks`, `subject_ranks`, `personal_records`, `user_achievements` | **PASS** | **NOT TESTED** | Next step: test with User A staging JWT |
| User A direct write to `achievements`, `ladder_tiers`, `daily_presence`, `progression_idempotency` | **PASS** | **NOT TESTED** | Next step: test with User A staging JWT |
| User A `profiles` update allowed on `(display_name, timezone)`; invalid zone normalizes to `UTC` | **PASS** | **NOT TESTED** | Schema verified; next step with live auth |
| User A legitimate RPC operations (`create_task`, `complete_task`, `add_workout`, etc.) | **PASS** | **NOT TESTED** | Next step: exercise with User A staging JWT |
| User B isolation (cannot read or mutate User A's private records) | **PASS** | **NOT TESTED** | Next step: cross-account test on staging |
| `anon` role rejected across private tables and `SECURITY DEFINER` RPCs | **PASS** | **NOT TESTED** | Privileges verified; next step via PostgREST curl |

---

## 3. Application CRUD & Feature Flows

| Test Case | Local (`PGlite` / Unit) | Live Staging Browser + Supabase Flow | Notes |
| :--- | :--- | :--- | :--- |
| Account login, logout & Auth callbacks (`/auth/callback`, `/auth/recovery-callback`) | **PASS** (`auth-urls.test.mjs`) | **NOT TESTED** | To be verified with staging test accounts |
| Task creation via `create_task()` RPC | **PASS** | **NOT TESTED** | Frontend wired to RPC; to be verified in UI |
| Task completion & server reward derivation | **PASS** | **NOT TESTED** | To be verified with live test account |
| One-off quest completion permanence across days | **PASS** | **NOT TESTED** | To be verified on staging |
| Habit completion & streak recalculation | **PASS** | **NOT TESTED** | To be verified on staging |
| Workout creation & bounds validation | **PASS** | **NOT TESTED** | `WorkoutEditor` updated |
| Workout soft archive/undo (`archive_recent_workout`) | **PASS** | **NOT TESTED** | Tested in PGlite; ready for staging |
| Study session creation & first-log LP advancement | **PASS** | **NOT TESTED** | `StudySessionEditor` updated |
| Study session soft archive/undo (`archive_recent_study_session`) | **PASS** | **NOT TESTED** | Tested in PGlite; ready for staging |
| XP updates, stats refresh, achievement unlocks | **PASS** | **NOT TESTED** | To be verified in UI |
| Action Streak vs Presence Streak separation | **PASS** | **NOT TESTED** | Verified in SQL |
| Local-day analytics (`xp_growth_weekly`, `workout_frequency_weekly`, `habit_consistency_by_weekday`) | **PASS** | **NOT TESTED** | Functions deployed on staging |

---

## 4. Idempotency & Concurrency

| Test Case | Local (`PGlite`) | Live Staging (`PostgREST`) | Notes |
| :--- | :--- | :--- | :--- |
| Replay with identical `p_request_id` returns cached receipt without duplicate XP | **PASS** | **NOT TESTED** | `progression_idempotency` table ready on staging |
| Out-of-bounds inputs roll back atomically leaving zero partial rows | **PASS** | **NOT TESTED** | Validation logic active in RPCs |
| Multi-connection parallel race condition test (`Promise.all`) | **NOT TESTED** | **NOT TESTED** | To be executed on staging |

---

## 5. Timezone & Boundary Matrix

| Test Case | Local (`PGlite` + Unit) | Live Supabase Staging | Notes |
| :--- | :--- | :--- | :--- |
| IANA validation & invalid fallback to `UTC` | **PASS** | **PASS** | `validate_iana_timezone()` deployed on staging |
| UTC midnight boundary & DST transitions | **PASS** | **NOT TESTED** | Next step: test with User A/B timezone profiles |
| Profile timezone switch (`sync_user_timezone`) | **PASS** | **NOT TESTED** | Next step: test with live account |
| Login presence generates `0 XP` and leaves Action Streak unchanged | **PASS** | **NOT TESTED** | `record_daily_presence` deployed on staging |
