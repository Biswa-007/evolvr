# Database Access Matrix — Phase 4 Security Hardening

**Migration:** `supabase/migrations/0012_security_timezone_hardening.sql`  
**Scope:** Tables, RLS policies, PostgreSQL grants, and RPC execute privileges after Phase 4 remediation.

---

## 1. Table Privileges & RLS Policies (Before vs. After `0012`)

| Table | Before (`0005` / `0011`) | After (`0012`) | Legitimate Client Operations |
| :--- | :--- | :--- | :--- |
| `public.profiles` | `SELECT`/`UPDATE` own row (`auth.uid() = id`); column-wide `UPDATE` | `SELECT` own; `UPDATE (display_name, timezone)` only; trigger `trg_profiles_normalize_timezone` validates IANA zone | Read profile on hydrate; update `display_name` & sync browser IANA `timezone` |
| `public.stats` | `stats_select_own`, **`stats_update_own`** (`auth.uid() = user_id`) -> clients could set arbitrary XP | `SELECT` own only (`stats_select_own`); `REVOKE ALL` + `GRANT SELECT` to `authenticated`; writes exclusively via `SECURITY DEFINER` RPCs | Dashboard, Profile, Journey hydration (`fetchStats`) |
| `public.xp_events` | `xp_events_select_own`, **`xp_events_insert_own`** -> clients could mint arbitrary XP events | `SELECT` own only (`xp_events_select_own`); immutable append-only ledger via `SECURITY DEFINER` RPCs; reversals use compensating `'adjustment'` rows | Slacking banner (`fetchDailyXpHistory`), Journey calendar, `xp_growth_weekly()` |
| `public.tasks` | Full CRUD (`select/insert/update/delete_own`) -> clients could alter `xp_reward`/`stat_type`, clear flags, or hard-delete history | `SELECT` own only (`tasks_select_own`); `REVOKE INSERT/UPDATE/DELETE`; new `completed_at` column + `create_task()` / `deactivate_task()` RPCs | Read tasks (`fetchTasks`), create via `create_task()`, soft-archive via `deactivate_task()` |
| `public.task_logs` | `select_own`, **`insert_own`** -> clients could insert arbitrary completion dates | `SELECT` own only (`task_logs_select_own`); appended solely inside `complete_task()` with server-derived `user_local_date` | Read today's completions (`fetchTasks`), Journey/Habit consistency |
| `public.workouts` | `select_own`, **`insert_own`**, **`delete_own`** | `SELECT` own non-archived rows (`auth.uid() = user_id and deleted_at is null`); writes/undo exclusively via `add_workout()` & `archive_recent_workout()` | Gym history (`fetchWorkouts`), workout logging, 15m safe undo |
| `public.workout_exercises` | `select_own`, **`insert_own`**, **`delete_own`** | `SELECT` own non-deleted workout exercises; writes via `add_workout()` | Gym exercise details & last-performance lookup |
| `public.study_sessions` | `select_own`, **`insert_own`**, **`delete_own`** | `SELECT` own non-archived rows (`auth.uid() = user_id and deleted_at is null`); writes/undo via `add_study_session()` & `archive_recent_study_session()` | Study history (`fetchStudySessions`), heatmap (`fetchFocusHeatmap`), 15m undo |
| `public.exercise_ranks` | `select_own`, **`insert_own`**, **`update_own`** | `SELECT` own only; updated solely inside `add_workout()` | Gym ladder rank cards (`fetchExerciseRanks`) |
| `public.subject_ranks` | `select_own`, **`insert_own`**, **`update_own`** | `SELECT` own only; updated solely inside `add_study_session()` | Study ladder rank cards (`fetchSubjectRanks`) |
| `public.personal_records` | `select_own`, **`insert_own`** | `SELECT` own only; updated solely inside `add_workout()` | Gym PR board (`fetchPersonalRecords`) |
| `public.user_achievements` | `select_own`, **`insert_own`** -> self-granting achievements | `SELECT` own only; unlocked solely inside `check_and_unlock_achievements()` | Achievement list (`fetchAchievements`) |
| `public.achievements` | `select_all` (`auth.role() = 'authenticated'`) | Unchanged RLS + explicit `REVOKE ALL; GRANT SELECT` to `authenticated` | Catalog join in `fetchAchievements` |
| `public.ladder_tiers` | `select_all` (`auth.role() = 'authenticated'`) | Unchanged RLS + explicit `REVOKE ALL; GRANT SELECT` to `authenticated` | Static tier lookup |
| `public.daily_presence` | Hardened in `0011` (`SELECT` own, writes only via `record_daily_presence`) | Unchanged (`0011` already blocked client DML and granted no XP) | Journey heatmap presence-only tiles (`fetchPresenceDates`) |
| `public.progression_idempotency` | *(New in `0012`)* | RLS enabled; `REVOKE ALL FROM PUBLIC, anon, authenticated` (server RPCs only) | Internal RPC deduplication cache (`complete_task`, `add_workout`, `add_study_session`) |

---

## 2. RPC Function Execution & Authorization Matrix (`0012`)

All hardened functions revoke `EXECUTE` from `PUBLIC` and `anon`, grant `EXECUTE` only to `authenticated`, run with an explicit `search_path`, and enforce caller identity via `auth.uid()`.

| Function | Signature (`public.*`) | Privilege Model | Authorization / Anti-Abuse Enforcement |
| :--- | :--- | :--- | :--- |
| `validate_iana_timezone` | `(p_timezone text) -> text` | `SECURITY DEFINER` (`pg_catalog, pg_temp`) | Lookup against `pg_catalog.pg_timezone_names`; falls back to `'UTC'` |
| `user_local_date` | `(p_user_id uuid, p_ts timestamptz default now()) -> date` | `SECURITY DEFINER` (`pg_catalog, pg_temp`) | Raises `'Forbidden'` if `auth.uid()` is non-null and differs from `p_user_id` |
| `sync_user_timezone` | `(p_timezone text) -> text` | `SECURITY DEFINER` (`pg_catalog, pg_temp`) | Requires `auth.uid()`; normalizes & persists valid IANA zone on `profiles` |
| `character_level_for_user` | `(p_user_id uuid) -> integer` | `SECURITY DEFINER` (`public, pg_temp`) | Enforces caller = `p_user_id` when `auth.uid()` is set |
| `is_active_on` | `(p_user_id uuid, p_date date) -> boolean` | `SECURITY DEFINER` (`public, pg_temp`) | Enforces caller = `p_user_id`; ignores archived (`deleted_at is not null`) & zero-effort (`counts_as_action = false`) rows |
| `task_current_streak` | `(p_task_id uuid) -> integer` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Ownership check against `tasks.user_id = auth.uid()`; uses `user_local_date()` |
| `task_success_rate` | `(p_task_id uuid, p_window_days integer default 30) -> integer` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Ownership check; clamps window `[1..365]`; uses `user_local_date()` |
| `profile_current_streak` | `(p_user_id uuid) -> integer` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Enforces caller = `p_user_id`; uses `user_local_date()` and qualifying actions only |
| `profile_longest_streak` | `(p_user_id uuid) -> integer` | `SECURITY DEFINER` (`public, pg_temp`) | Enforces caller = `p_user_id`; excludes archived & non-qualifying rows |
| `check_and_unlock_achievements` | `(p_user_id uuid)` | `SECURITY DEFINER` (`public, pg_temp`) | Enforces caller = `p_user_id`; excludes archived workouts |
| `xp_growth_weekly` | `(p_weeks integer default 8)` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Uses `auth.uid()`, local week start via `user_local_date()`, clamps `[1..52]` |
| `workout_frequency_weekly` | `(p_weeks integer default 6)` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Uses `auth.uid()`, excludes archived/zero-effort rows, clamps `[1..52]` |
| `habit_consistency_by_weekday` | `(p_days integer default 28)` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Uses `auth.uid()`, local date range `[today - days + 1 .. today]`, clamps `[1..365]` |
| `create_task` | `(p_title, p_type, p_difficulty, p_stat_type) -> jsonb` | `SECURITY DEFINER` (`public, pg_temp`) | Requires `auth.uid()`; validates length/enums; enforces 60 active cap; derives `xp_reward` server-side |
| `deactivate_task` | `(p_task_id uuid) -> boolean` | `SECURITY DEFINER` (`public, pg_temp`) | Requires `auth.uid()` ownership match on `tasks` |
| `complete_task` | `(p_task_id uuid, p_request_id text default null, p_timezone text default null) -> jsonb` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Locks task (`FOR UPDATE`); blocks repeatable `quest` via `completed_at` & `task_logs`; local day check for `habit`; idempotency cache; server-derived reward |
| `add_workout` | `(p_name, p_duration_minutes, p_exercises, p_request_id default null, p_timezone default null) -> jsonb` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Idempotency cache; duration `[0..600]`, `[1..30]` exercises, `[1..20]` sets, weight `[0..1000]`, reps `[0..500]`; `0 XP` & `counts_as_action=false` if duration `<5m` or `0` valid sets; `300 XP` cap |
| `add_study_session` | `(p_subject, p_duration_minutes, p_topics, p_notes, p_request_id default null, p_timezone default null) -> jsonb` | `SECURITY DEFINER` (`public, pg_catalog, pg_temp`) | Idempotency cache; duration `[0..600]`, `<=20` topics; `0 XP` & `counts_as_action=false` if `<5m`; `180 XP` cap; fixes first-log `subject_ranks` LP advancement |
| `archive_recent_workout` | `(p_workout_id uuid) -> jsonb` | `SECURITY DEFINER` (`public, pg_temp`) | 15-minute soft-archive window; preserves `xp_events` audit ledger + inserts compensating negative `'adjustment'` row |
| `archive_recent_study_session` | `(p_session_id uuid) -> jsonb` | `SECURITY DEFINER` (`public, pg_temp`) | 15-minute soft-archive window; preserves `xp_events` audit ledger + inserts compensating negative `'adjustment'` row |
| `record_daily_presence` | `(p_timezone text default 'UTC') -> void` | `SECURITY DEFINER` (`public, pg_temp`, from `0011`) | Requires `auth.uid()`; validates IANA timezone; writes `daily_presence` only; awards `0 XP` |
