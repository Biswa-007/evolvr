# EVOLVR — Phase 4B Staging Verification Test Matrix

**Branch:** `redesign/pixel-rpg-v1`  
**Observed Local Config Ref:** `mwzgrodvsvlbcancsxnd` (`evolr` — sole configured project; **not mutated**)  
**Dedicated Staging Project Status:** **NONE CONFIGURED** (`supabase/config.toml` absent; no staging ref confirmed)

> **Status Key:**  
> - **PASS**: Observed passing after final code state in that environment.  
> - **FAIL**: Failed verification.  
> - **NOT TESTED**: Not exercised in that environment (requires live Next.js UI + remote Supabase Auth/PostgREST or manual multi-session harness).  
> - **BLOCKED**: Halted intentionally by Phase 4B safety gate because no dedicated staging Supabase project exists / confirmation is pending.

---

## 1. Local Baseline & Migration Preflight Verification

| Area | Test / Check | Local (`Node` / `PGlite` / `Next`) | Live Supabase Staging | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Full local suite | `npm test` (`tests/evolvr-redesign/*.test.*`) | **PASS** (`40/40`, `0` fail, `0` skip) | N/A | Includes 35 unit tests + 5 SQL integration tests (`db-security.test.mjs`) |
| TypeScript check | `npx tsc --noEmit --incremental false` | **PASS** (`0` errors) | N/A | Strict whole-project check |
| ESLint check | `npm run lint` | **PASS** (`0` errors, `0` warnings) | N/A | Clean lint |
| Production build | `npm run build` | **PASS** (`13/13` routes generated) | N/A | Turbopack build succeeded (`5.7s` compile) |
| Migration `0001`–`0012` sequential apply | Boot fresh DB with `pgcrypto` + `uuid_ossp` and run `0001`–`0012` | **PASS** | **BLOCKED** | Blocked pending dedicated staging ref + user confirmation |
| Double-apply idempotency (`0011` + `0012`) | Re-execute `0011` and `0012` twice sequentially | **PASS** | **BLOCKED** | Zero errors, no duplicate overloads (`1` per RPC) |
| `SECURITY DEFINER` metadata & grants | Query `pg_proc` (`prosecdef`, pinned `search_path`, `anon=false`, `authenticated=true` across 20 RPCs) | **PASS** | **BLOCKED** | Verified via `pg_proc` & `has_function_privilege` |
| Post-`0012` signup trigger | Insert new user in `auth.users` after `0012` revocations | **PASS** | **BLOCKED** | `handle_new_user()` seeds 5 `stats`, 3 `tasks`, `'UTC'` `profiles` |

---

## 2. Phase 4B Section 5 — Security Model (`User A`, `User B`, `Anon`)

| Test Case | Disposable Postgres (`PGlite` `authenticated` / `anon` roles) | Live Supabase Staging (`PostgREST` / `GoTrue`) | Notes |
| :--- | :--- | :--- | :--- |
| User A direct `INSERT`/`UPDATE`/`DELETE` on `stats` | **PASS** | **BLOCKED** | Rejected with `permission denied` |
| User A direct `INSERT`/`UPDATE`/`DELETE` on `xp_events` | **PASS** | **BLOCKED** | Rejected with `permission denied` |
| User A direct `INSERT` on `tasks`, `task_logs`, `workouts`, `workout_exercises`, `study_sessions` | **PASS** | **BLOCKED** | Rejected with `permission denied` |
| User A direct write to `exercise_ranks`, `subject_ranks`, `personal_records`, `user_achievements` | **PASS** | **BLOCKED** | Rejected with `permission denied` |
| User A direct write to `achievements`, `ladder_tiers`, `daily_presence`, `progression_idempotency` | **PASS** | **BLOCKED** | Rejected (`permission denied`) |
| User A `profiles` self-update (`display_name`, `timezone`) allowed; `created_at` blocked | **PASS** | **BLOCKED** | Column grant enforced; `'Mars/Olympus'` -> `'UTC'` |
| User A can perform legitimate `create_task`, `complete_task`, `add_workout`, `add_study_session`, `deactivate_task`, `archive_recent_*` | **PASS** | **BLOCKED** | Verified via RPC calls under `authenticated` |
| User B cannot read User A `stats`, `tasks`, `workouts` | **PASS** | **BLOCKED** | RLS isolates rows cleanly (`0` rows) |
| User B cannot invoke `complete_task` / `deactivate_task` / `profile_current_streak` / `user_local_date` / `check_and_unlock_achievements` for User A | **PASS** | **BLOCKED** | Rejected (`Task not found` / `Forbidden`) |
| `anon` role rejected across private tables and `SECURITY DEFINER` RPCs | **PASS** | **BLOCKED** | Rejected (`permission denied` / `Not authenticated`) |

---

## 3. Phase 4B Section 6 — Application CRUD & Feature Flows

| Test Case | Disposable Postgres / Unit Scope | Live Staging Browser + Supabase Flow | Notes |
| :--- | :--- | :--- | :--- |
| Account login, logout & Auth callbacks (`/auth/callback`, `/auth/recovery-callback`) | **NOT TESTED** (`PGlite` has no GoTrue HTTP endpoints; `auth-urls.test.mjs` covers URL helpers only) | **BLOCKED** | Requires dedicated staging GoTrue instance |
| Task creation via `create_task()` RPC | **PASS** (SQL RPC) | **BLOCKED** | Frontend `queries.ts` updated to `.rpc("create_task")`; live UI button blocked pending staging |
| Task completion & `xp_reward` server derivation | **PASS** (SQL RPC) | **BLOCKED** | Live UI click & modal behavior pending staging |
| One-off quest completion permanence across days | **PASS** (SQL RPC) | **BLOCKED** | `completed_at` enforced across dates |
| Habit completion & streak recalculation | **PASS** (SQL RPC) | **BLOCKED** | Daily uniqueness enforced per `user_local_date` |
| Task editing | **NOT TESTED** | **NOT TESTED** | Currently UI only supports creating & deactivating (`deactivate_task`), not inline editing |
| Workout creation & bounds validation | **PASS** (SQL RPC) | **BLOCKED** | `WorkoutEditor` updated to await + handle errors; live browser verification blocked |
| Workout soft archive/undo (`archive_recent_workout`) | **PASS** (SQL RPC) | **BLOCKED** | Appends compensating negative `'adjustment'` row; live UI undo button (if surfaced) not triggered yet |
| Study session creation & first-log LP advancement | **PASS** (SQL RPC) | **BLOCKED** | `StudySessionEditor` updated to await + handle errors |
| Study session soft archive/undo (`archive_recent_study_session`) | **PASS** (SQL RPC) | **BLOCKED** | Compensating negative `'adjustment'` verified |
| XP updates, stats refresh, achievement unlocks | **PASS** (SQL RPC + `store.ts` refresh) | **BLOCKED** | Live UI popup & achievement toast flow pending staging |
| Action Streak vs Presence Streak separation & zero-XP presence | **PASS** (SQL RPC + unit tests) | **BLOCKED** | Verified `record_daily_presence` adds `0 XP` & `0` Action Streak |
| Local-day analytics (`xp_growth_weekly`, `workout_frequency_weekly`, `habit_consistency_by_weekday`, `fetchDailyXpHistory`, `fetchFocusHeatmap`) | **NOT TESTED** (functions compiled cleanly in `PGlite`; frontend local date helpers tested in `date-keys.test.mjs`) | **BLOCKED** | Live staging dashboard & Analytics UI charts pending staging |

---

## 4. Phase 4B Section 7 — Idempotency & Concurrency

| Test Case | Local (`PGlite`) | Live Staging (`PostgREST`) | Notes |
| :--- | :--- | :--- | :--- |
| Repeated identical `p_request_id` (`complete_task`, `add_workout`) returns cached payload without duplicate XP | **PASS** | **BLOCKED** | Single-connection sequential replay verified |
| Failed / out-of-bounds transaction rolls back cleanly with zero partial rows | **PASS** | **BLOCKED** | Tested duration `700` & weight `5000 kg` |
| Request ID cross-RPC namespace isolation (`rpc_name` in PK) | **PASS** (schema verified; PK `(user_id, rpc_name, request_key)`) | **BLOCKED** | Different RPCs cannot collide; same RPC + different payload reuses cached receipt without granting extra XP |
| True parallel concurrent HTTP requests (race condition test with `Promise.all`) | **NOT TESTED** (`PGlite` runs single-session WASM SQL) | **BLOCKED** | Must be run against multi-connection PostgreSQL on Supabase staging |

---

## 5. Phase 4B Section 8 — Timezone & Boundary Matrix

| Test Case | Local (`PGlite` + `date-keys.test.mjs`) | Live Supabase Staging | Notes |
| :--- | :--- | :--- | :--- |
| IANA validation (`Asia/Kolkata`, `America/New_York`) & invalid fallback (`'Invalid/Zone'` / `'Mars/Olympus'` -> `'UTC'`) | **PASS** | **BLOCKED** | Verified in `validate_iana_timezone()` and `trg_profiles_normalize_timezone` |
| UTC midnight boundary (`2026-11-11T19:30:00Z` -> `2026-11-12` IST vs `2026-11-11` UTC) | **PASS** | **BLOCKED** | Verified in SQL & `date-keys.ts` unit suite |
| DST transitions (`America/New_York` spring-forward & fall-back) | **PASS** | **BLOCKED** | Verified in SQL & `addDaysToDateKey` unit tests |
| Consecutive local calendar dates / streak calculation | **PASS** (`computePresenceStreaks` & SQL streak logic) | **BLOCKED** | Multi-day live user test pending staging |
| Profile timezone switch (`sync_user_timezone`) | **PASS** | **BLOCKED** | Tested in SQL; live multi-account test pending staging |
| Login presence generates `0 XP` & leaves Action Streak unchanged | **PASS** | **BLOCKED** | Verified `daily_presence` isolation |

---

## 6. Unresolved Risks Requiring Live Staging Execution Before Production

1. **Multi-connection concurrency on `progression_idempotency`:** Single-session PGlite cannot reproduce true concurrent Postgres connections hitting the same `p_request_id` or `complete_task(task_id)` simultaneously (`FOR UPDATE` row lock + unique PK `on conflict do nothing` behavior needs live HTTP `Promise.all` validation against staging).
2. **PostgREST schema cache & JWT integration:** Live Supabase PostgREST parameter matching (`create_task`, `deactivate_task`, `complete_task`, `add_workout`, `add_study_session`, `sync_user_timezone`) and browser `.env.local` auth session flows (`/auth/callback`, `/auth/recovery-callback`) must be exercised end-to-end against a dedicated staging project before production rollout.
3. **Production certification:** **Not granted.** Phase 4B staging verification remains gated until a dedicated staging Supabase project is provisioned and confirmed.
