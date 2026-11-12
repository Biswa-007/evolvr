# EVOLVR — Phase 4B Supabase Staging Verification & Preflight Report

**Branch:** `redesign/pixel-rpg-v1` (checkpoint `cd63304`)  
**Target Migration Sequence:** `0001`–`0010` (baseline) -> `0011_daily_presence.sql` -> `0012_security_timezone_hardening.sql`  
**Staging Mutation Status:** **STOPPED BEFORE DATABASE MUTATION (BLOCKED — NO DEDICATED STAGING PROJECT CONFIGURED)**

---

## 1. Executive Decision & Target Identification

Under **Phase 4B Section 1 & Section 2**, no migration may be applied without verifying and explicitly confirming a dedicated staging project separate from production, and if no dedicated staging project exists, database mutation must stop and setup instructions must be prepared instead.

### Discovered Linked Configuration (Non-Secret Metadata Only)

| Property | Observed Source | Value |
| :--- | :--- | :--- |
| **Project Reference** | `supabase/.temp/project-ref`, `supabase/.temp/linked-project.json`, `.env.local` host | `mwzgrodvsvlbcancsxnd` |
| **Project Name** | `supabase/.temp/linked-project.json` | `evolr` |
| **Organization Slug / ID** | `supabase/.temp/linked-project.json` | `kgwqplakseykfqmwcyah` |
| **Remote Engine Metadata** | `supabase/.temp/{postgres,rest,gotrue}-version` | Postgres `17.6.1.127`, PostgREST `v14.5`, GoTrue `v2.192.0` |
| **Supabase CLI (`supabase/config.toml`)** | Repository root / PATH | `supabase/config.toml` absent; no `supabase` CLI binary installed globally or in `node_modules` |
| **Dedicated Staging Project** | `.env*`, `supabase/` | **None configured.** `.env.local` and `supabase/.temp/` point to the single linked `"evolr"` project (`mwzgrodvsvlbcancsxnd`) previously used for live auth checks. |
| **Current Remote Schema History** | Remote Supabase instance | **Not queried / Not mutated** to avoid connecting to or modifying what may be production without explicit confirmation. |

> [!IMPORTANT]
> **Confirmation Required:** Because `mwzgrodvsvlbcancsxnd` (`evolr`) is the sole linked Supabase project and may be production, **no migrations were applied, no test users were created on Supabase, and no remote database state was inspected or altered.**

---

## 2. Static & Disposable PostgreSQL Migration Preflight (`0011` & `0012`)

Before any remote staging run, migrations `0001`–`0012` were audited in full and executed sequentially inside an in-process WebAssembly PostgreSQL engine (`@electric-sql/pglite` with `pgcrypto` and `uuid_ossp` extensions and simulated Supabase `auth` roles/claims).

### 2.1 Dependency & Sequence Verification
1. **`0001`–`0010` (Baseline):** Provides `ladder_tiers`, core user/progression tables (`profiles`, `stats`, `xp_events`, `tasks`, `task_logs`, `workouts`, `workout_exercises`, `exercise_ranks`, `personal_records`, `study_sessions`, `subject_ranks`, `achievements`, `user_achievements`), math/streak helpers, permissive `0005` policies, signup trigger `handle_new_user()`, initial RPCs (`0007`–`0009`), and `tasks_xp_reward_matches_difficulty` (`0010`).
2. **`0011_daily_presence.sql`:**
   - Creates `public.daily_presence` (`unique (user_id, presence_date)`), `idx_daily_presence_user_date`, enables RLS, sets `daily_presence_select_own`, drops `daily_presence_insert_own`, revokes DML from `public`/`anon`/`authenticated`, grants `select` to `authenticated`, and creates `public.record_daily_presence(p_timezone text default 'UTC')` (`SECURITY DEFINER`, `set search_path = public, pg_temp`, `revoke all from public, anon`, `grant execute to authenticated`).
   - Re-application safety: DDL uses `create table if not exists`, `create index if not exists`, `drop policy if exists`, and `create or replace function`. Verified safe when re-run twice cleanly in PGlite.
3. **`0012_security_timezone_hardening.sql`:**
   - Depends on `pg_catalog.pg_timezone_names` (built-in PostgreSQL catalog) and objects created in `0001`–`0010`. Does not depend on `0011` directly except by migration ordering `0011` -> `0012`.
   - Adds `validate_iana_timezone()`, `user_local_date()`, `sync_user_timezone()`, `normalize_profile_timezone_before_write()` trigger (`trg_profiles_normalize_timezone`, `BEFORE INSERT OR UPDATE OF timezone on public.profiles`), `tasks.completed_at`, `workouts.{xp_awarded, counts_as_action, deleted_at}`, `study_sessions.{xp_awarded, counts_as_action, deleted_at}`, and `public.progression_idempotency(user_id, rpc_name, request_key)`.

### 2.2 Policy, Overload & Privilege Preflight Findings
- **Permissive `OR` policy cleanup (`0005` -> `0012`):** Verified every `*_insert_own`, `*_update_own`, and `*_delete_own` policy from `0005_rls.sql` is explicitly dropped via `drop policy if exists`, AND table-level `revoke all` + `grant select` (or `grant select, update (display_name, timezone)` on `profiles`) closes DML at both privilege and RLS layers.
- **Function overload safety:** `0012` explicitly executes `drop function if exists` for old 1-arg `complete_task(uuid)`, 3-arg `add_workout(text, integer, jsonb)`, and 4-arg `add_study_session(text, integer, text[], text)` before creating the updated signatures with optional `p_request_id` and `p_timezone` defaults. Verified via `pg_proc`: exactly `1` overload exists per RPC.
- **`SECURITY DEFINER` & `search_path` audit:** Verified across all `20` `SECURITY DEFINER` RPCs in `0011` + `0012` via `pg_proc`:
  - `prosecdef = true` on all `20` functions.
  - Explicit `search_path` pinned (`public, pg_temp` or `public, pg_catalog, pg_temp`) on all `20` functions.
  - `has_function_privilege('anon', oid, 'execute') = false` and `has_function_privilege('authenticated', oid, 'execute') = true` on all `20` functions.
- **Signup trigger compatibility (`0006` + `0012`):** `handle_new_user()` trigger on `auth.users` runs as table/function owner (`postgres`) with `SECURITY DEFINER`, cleanly seeding `profiles`, `stats`, and starter `tasks` for new accounts even after `authenticated` DML grants are revoked; `trg_profiles_normalize_timezone` normalizes `'UTC'` on insert without errors.
- **Lock & downtime footprint:** `ALTER TABLE ... ADD COLUMN ... DEFAULT ...` is metadata-only on PostgreSQL 17 (`17.6.1.127`); only brief `ACCESS EXCLUSIVE` metadata locks occur during `ALTER TABLE` / `DROP POLICY` / `REVOKE`. Existing `workouts` / `study_sessions` default to `counts_as_action = true` and `deleted_at = null`, preserving historical streaks and `xp_events` untouched.
- **Re-application idempotency:** Re-running both `0011_daily_presence.sql` and `0012_security_timezone_hardening.sql` a second time succeeded with zero errors in disposable PostgreSQL (`PGlite`). Note: `create_task`/`deactivate_task`/`complete_task`/etc. in `0012` run cleanly under standard Supabase SQL migration runners that track applied migration versions in `supabase_migrations.schema_migrations`.

---

## 3. Dedicated Staging Project Setup Instructions (Action Required Before Execution)

To complete live Supabase staging verification safely without risking production data:

1. **Create a dedicated disposable staging project in Supabase Dashboard** (e.g., `evolvr-staging`, separate from `mwzgrodvsvlbcancsxnd`).
2. **Install / run Supabase CLI and link strictly to the staging ref:**
   ```bash
   npx supabase login
   npx supabase link --project-ref <STAGING_PROJECT_REF>
   npx supabase migration list --linked
   ```
3. **Confirm baseline migrations (`0001`–`0010`) exist on staging**, then dry-run and apply `0011` followed by `0012`:
   ```bash
   # Ensure only 0001-0010 are applied first, OR push 0001-0010 if fresh staging DB:
   npx supabase db push --dry-run
   # Apply 0011 first, verify public.daily_presence and record_daily_presence, then apply 0012
   npx supabase db push --linked
   ```
   *(If applying manually in staging SQL Editor instead of CLI: run `0001`–`0010` in order if blank DB -> run `0011_daily_presence.sql` -> verify `public.daily_presence` & `record_daily_presence` -> run `0012_security_timezone_hardening.sql` -> execute `NOTIFY pgrst, 'reload schema';`.)*
4. **Point local test environment to staging ONLY in an uncommitted `.env.local` (or `.env.staging.local`) with staging URL & staging anon key:**
   - Never use production service-role credentials.
   - Create two ordinary test accounts (User A & User B) on staging via standard Supabase Auth signup (`signUp`).
5. **Confirm staging `<STAGING_PROJECT_REF>` to resume live Phase 4B verification** (real PostgREST exploit checks, concurrent multi-connection idempotency tests, live UI flows, and auth callbacks against staging).
