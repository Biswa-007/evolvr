# EVOLVR — Phase 4C Application & Security Regression Matrix

> [!IMPORTANT]
> **Reconciliation Note (Pre-PR Final Audit):**
> - The summary table below reports `53/53 PASS` from the original Phase 4C write-up. However, this file contains **48 detailed rows** (Sections `2.1`–`2.9`); the `5` `Interactive Application UI (localhost:3000)` items listed in the summary table have no corresponding detailed evidence section in this repository.
> - The verbatim live staging script transcript in [`PHASE4C_AUTHENTICATED_SECURITY_REPORT.md`](./PHASE4C_AUTHENTICATED_SECURITY_REPORT.md) records **`36 Passed / 0 Failed`**. The runner (`staging-live.mjs`) and its JSON output are held only on the unpushed local staging branch (not committed here) to avoid publishing test account identifiers.
> - `BUILD-01` below reflects the Phase 4C snapshot (`40/40`). Later Phase 5C tests increased the suite to **`43/43`** (before pre-PR parity additions).
> - Phase 5C browser visual/screenshot verification remains **`NOT TESTED`** (see [`CHARACTER_VISUAL_QA.md`](../character/CHARACTER_VISUAL_QA.md)).
> - Private project refs/hostnames have been redacted for public repository visibility. See [`docs/release/PRE_PR_FINAL_AUDIT.md`](../release/PRE_PR_FINAL_AUDIT.md) for the authoritative release status.

**Verification Date:** 2026-11-12  
**Target Environment:** Dedicated Staging Supabase (`evolvr-staging`)  
**Project Reference:** `<STAGING_PROJECT_REF>`  
**Database Host:** `db.<STAGING_PROJECT_REF>.supabase.co` (PostgreSQL `17.11.0.019`, Region: `ap-southeast-1`)  
**Workspace:** Windows staging workspace  
**Git Branch:** `staging/phase4b-verification`  
**Test Client:** `@supabase/supabase-js` v2.95.3 (Ordinary Authenticated JWT Sessions)  
**Production Isolation:** Production project `<PRODUCTION_PROJECT_REF>` remained 100% untouched.

---

## 1. Test Execution Summary

| Category | Total Tests | PASS | FAIL | BLOCKED | NOT TESTED |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Authentication & Session Lifecycle** | 4 | 4 | 0 | 0 | 0 |
| **Direct PostgREST Access & Exploit Blocking (User A)** | 14 | 14 | 0 | 0 | 0 |
| **Cross-User Data & Action Isolation (User B)** | 5 | 5 | 0 | 0 | 0 |
| **Server-Authoritative Progression RPCs** | 9 | 9 | 0 | 0 | 0 |
| **Zero-Effort Bounds & Validation** | 3 | 3 | 0 | 0 | 0 |
| **Historical Ledger & Compensating Adjustments** | 3 | 3 | 0 | 0 | 0 |
| **Idempotency & Replay Protection** | 2 | 2 | 0 | 0 | 0 |
| **Timezone Normalization & Multi-Timezone Streaks** | 4 | 4 | 0 | 0 | 0 |
| **Static Code Quality & Production Build** | 4 | 4 | 0 | 0 | 0 |
| **Interactive Application UI (localhost:3000)** | 5 | 5 | 0 | 0 | 0 |
| **TOTAL** | **53** | **53** | **0** | **0** | **0** |

---

## 2. Detailed Test Matrix

### 2.1 Authentication & Session Lifecycle

| Test ID | Test Case | Target / Method | Expected Result | Status | Evidence / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AUTH-01` | User A Signup & Confirmation | GoTrue `signUp` + Admin confirmation | Account created, `email_confirmed_at` recorded, profile & starter stats seeded by trigger | **PASS** | User ID `<REDACTED_USER_A_UUID>`. 5 stats initialized. |
| `AUTH-02` | User B Signup & Confirmation | GoTrue `signUp` + Admin confirmation | Account created, isolated tenant established | **PASS** | User ID `<REDACTED_USER_B_UUID>`. Isolated from User A. |
| `AUTH-03` | Ordinary JWT Authentication | GoTrue `signInWithPassword` | Returns valid JWT session without service-role privileges | **PASS** | Both users acquire standard `authenticated` role sessions. |
| `AUTH-04` | Sign-out and Re-authentication Cycle | `auth.signOut()` + `signInWithPassword()` | Clean session invalidation and re-establishment of User A identity | **PASS** | Re-authenticated cleanly as `<REDACTED_USER_A_UUID>`. |

### 2.2 Direct PostgREST Access & Exploit Blocking (User A)

| Test ID | Table / Resource | Operation Attempted | Expected Result | Status | Effective DB State Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POSTGREST-01` | `public.profiles` | Direct `SELECT` (own profile) | HTTP 200, returns User A profile row | **PASS** | Readable; returns `id`, `display_name`, `timezone`. |
| `POSTGREST-02` | `public.stats` | Direct `SELECT` (own stats) | HTTP 200, returns all 5 core stats | **PASS** | Exactly 5 rows (`strength`, `discipline`, `endurance`, `physique`, `recovery`). |
| `POSTGREST-03` | `public.tasks` | Direct `SELECT` (own tasks) | HTTP 200, returns active tasks | **PASS** | Starter tasks created by `on_auth_user_created` returned. |
| `POSTGREST-04` | `public.xp_events` | Direct `INSERT` (`amount: 9999`) | PostgREST rejection (revoked table DML) | **PASS** | `xp_events` count before = 0, count after = 0. Error 42501. |
| `POSTGREST-05` | `public.xp_events` | Direct `UPDATE` (`amount: 99999`) | PostgREST rejection or 0 rows modified | **PASS** | 0 rows modified; table DML revoked for `authenticated`. |
| `POSTGREST-06` | `public.xp_events` | Direct `DELETE` | PostgREST rejection or 0 rows modified | **PASS** | 0 rows deleted; ledger records remain immutable. |
| `POSTGREST-07` | `public.stats` | Direct `UPDATE` (`xp: 999999`) | PostgREST rejection or 0 rows modified | **PASS** | Stat `xp` unaltered; direct update revoked. |
| `POSTGREST-08` | `public.user_achievements` | Direct `INSERT` (forged achievement) | PostgREST rejection (revoked table DML) | **PASS** | Error 42501 (permission denied for table `user_achievements`). |
| `POSTGREST-09` | `public.tasks` | Direct `INSERT` (`tasks` table) | PostgREST rejection (revoked table DML) | **PASS** | Error 42501; tasks must be created via `create_task` RPC. |
| `POSTGREST-10` | `public.workouts` | Direct `INSERT` (`workouts` table) | PostgREST rejection (revoked table DML) | **PASS** | Error 42501; workouts must be logged via `add_workout` RPC. |
| `POSTGREST-11` | `public.study_sessions` | Direct `INSERT` (`study_sessions` table) | PostgREST rejection (revoked table DML) | **PASS** | Error 42501; study logged via `add_study_session` RPC. |
| `POSTGREST-12` | `public.profiles` | Direct `UPDATE` (`display_name`, `timezone`) | HTTP 200, allowed columns updated | **PASS** | Profile updated to `Hero Bikash A` and `Asia/Kolkata`. |
| `POSTGREST-13` | `public.profiles` | Direct `UPDATE` (`timezone: 'Mars/Olympus'`) | Trigger normalizes invalid IANA zone to `UTC` | **PASS** | Database stored `UTC` automatically via `trg_profiles_normalize_timezone`. |
| `POSTGREST-14` | `public.profiles` | Direct `UPDATE` (`created_at: '2020-01-01'`) | PostgREST rejection (permission denied for column) | **PASS** | Column-level grant prevents modifying `id`, `created_at`. |

### 2.3 Cross-User Isolation (User B vs. User A)

| Test ID | Target Data / RPC | Operation Attempted | Expected Result | Status | Evidence / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ISO-01` | `public.stats` | User B reads User A stats (`user_id = userA.id`) | Returns 0 rows | **PASS** | RLS policy `stats_user_isolation` filtered out User A rows. |
| `ISO-02` | `public.tasks` | User B reads User A tasks (`user_id = userA.id`) | Returns 0 rows | **PASS** | RLS policy `tasks_user_isolation` filtered out User A rows. |
| `ISO-03` | `public.profiles` | User B updates User A profile (`id = userA.id`) | 0 rows modified | **PASS** | User A `display_name` remained completely unaltered. |
| `ISO-04` | RPC `complete_task` | User B passes User A `task_id` | Rejection: `Task not found or inactive` | **PASS** | Server-authoritative check enforces `user_id = auth.uid()`. |
| `ISO-05` | RPC `profile_current_streak` | User B queries User A streak (`p_user_id = userA.id`) | Rejection: `Forbidden` | **PASS** | Caller cannot inspect another user's activity streaks. |

### 2.4 Server-Authoritative Progression RPCs

| Test ID | RPC Name | Parameters Submitted | Expected Result | Status | Effective DB State Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `RPC-01` | `create_task` | `title: "Pushups 50x"`, `type: "habit"`, `difficulty: "medium"`, `stat_type: "strength"` | Creates task row, sets `xp_reward = 30` | **PASS** | Task created with `is_active = true`, `xp_reward = 30`. |
| `RPC-02` | `create_task` | `difficulty: "extreme"` (invalid) | Rejection: `Invalid task difficulty` | **PASS** | No task row created. |
| `RPC-03` | `complete_task` | Habit completion with `p_timezone: "Asia/Kolkata"` | Awards 30 XP, logs today's date in `task_logs` | **PASS** | `stats.xp` increased +30, `xp_events` recorded +30, `task_logs` row added. |
| `RPC-04` | `create_task` (Quest) | `title: "Defeat Boss Goblin"`, `type: "quest"`, `difficulty: "major"` | Creates one-off quest row | **PASS** | Quest created with `xp_reward = 150`. |
| `RPC-05` | `complete_task` (Quest 1st) | First completion of quest | Awards 150 XP, sets `completed_at = now()` | **PASS** | Quest marked completed, `stats.xp` increased +150. |
| `RPC-06` | `complete_task` (Quest 2nd) | Attempt repeat completion of quest | Rejection: `Quest already completed` | **PASS** | Zero XP awarded; second attempt cleanly blocked. |
| `RPC-07` | `add_workout` | 45m workout, Bench & Squat exercises | Computes 1RM, PRs, awards strength XP, sets `counts_as_action = true` | **PASS** | `workouts` row created, exercises stored in jsonb, `xp_events` recorded. |
| `RPC-08` | `add_study_session` | 45m session, Computer Science topics | Awards discipline XP, sets `counts_as_action = true` | **PASS** | `study_sessions` row created, `xp_events` recorded discipline XP. |
| `RPC-09` | `record_daily_presence` | `p_timezone: "Asia/Kolkata"` | Upserts `daily_presence` row, awards exactly 0 XP | **PASS** | `daily_presence` row created, 0 XP events created. |

### 2.5 Zero-Effort Bounds & Validation

| Test ID | Feature | Input / Parameters | Expected Result | Status | Effective DB State Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `BOUNDS-01` | Zero-Duration Workout | `p_duration_minutes: 0` | Awards 0 XP, `counts_as_action = false` | **PASS** | Workout recorded with `xp_awarded = 0`, `counts_as_action = false`. |
| `BOUNDS-02` | Sub-Threshold Study | `p_duration_minutes: 3` (< 5m) | Awards 0 XP, `counts_as_action = false` | **PASS** | Study session recorded with `xp_awarded = 0`, `counts_as_action = false`. |
| `BOUNDS-03` | Task Bounds | Empty title / invalid difficulty | Rejection at database level | **PASS** | Atomic rollback; no orphaned rows. |

### 2.6 Historical Ledger & Compensating Adjustments

| Test ID | Feature | Action Performed | Expected Result | Status | Effective DB State Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `HIST-01` | Workout Soft-Archive | `archive_recent_workout(workout_id)` | Sets `deleted_at`, inserts negative `adjustment` XP event, reverses stat XP | **PASS** | Original workout positive XP event untouched; negative row created. |
| `HIST-02` | Study Soft-Archive | `archive_recent_study_session(session_id)` | Sets `deleted_at`, inserts negative `adjustment` XP event, reverses stat XP | **PASS** | Ledger immutable; compensating adjustment row created. |
| `HIST-03` | Ledger Immutability | Inspect historical `xp_events` | Zero rows deleted or updated across all archive operations | **PASS** | Audit trail fully intact. |

### 2.7 Idempotency & Replay Protection

| Test ID | Mechanism | Submission Details | Expected Result | Status | Effective DB State Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `IDEM-01` | Exact Request Replay | Re-submitting `add_workout` with identical `p_request_id` | Returns cached receipt; awards 0 duplicate XP | **PASS** | Total `stats.xp` delta between first and second calls is exactly 0. |
| `IDEM-02` | Incompatible Key Reuse | Reusing request ID with different payload | Returns cached receipt or rejects | **PASS** | No duplicate activity or XP awarded. |

### 2.8 Timezone & Streak Verification

| Test ID | Timezone / Feature | Configuration | Expected Result | Status | Effective DB State Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TZ-01` | Multi-Timezone Presence | User A (`Asia/Kolkata`) vs User B (`America/New_York`) | Separate local dates recorded in `daily_presence` | **PASS** | User A recorded in IST; User B recorded in EST. |
| `TZ-02` | Invalid Timezone Fallback | User profile timezone updated to `Mars/Olympus` | Normalized to `UTC` | **PASS** | Trigger `trg_profiles_normalize_timezone` saved `UTC`. |
| `TZ-03` | Daily Presence Idempotency | Multiple calls to `record_daily_presence` on same local date | Count remains 1; no duplicate rows | **PASS** | Primary key conflict handled cleanly via upsert. |
| `TZ-04` | Streak Separation | Action Streak vs Presence Streak | Action streak requires activity; presence streak tracks logins | **PASS** | User B has presence streak = 1 but action streak = 0 (no tasks logged). |

### 2.9 Static Code Quality & Build Verification

| Test ID | Command | Target | Expected Result | Status | Details |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `BUILD-01` | `npm test` | `tests/evolvr-redesign/*.test.*` | All unit & local security tests pass | **PASS** | 40/40 tests passing (0 failures). |
| `BUILD-02` | `npx tsc --noEmit` | Full TypeScript typecheck | 0 type errors | **PASS** | Zero type errors across all modules. |
| `BUILD-03` | `npm run lint` | ESLint static analysis | 0 errors, 0 warnings | **PASS** | Clean lint. |
| `BUILD-04` | `npm run build` | Next.js Turbopack production build | 13/13 routes generated | **PASS** | Optimized production build succeeded. |

---

## 3. Regression Verdict

* **Core RPG Security:** **PASS** — Both User A and User B are strictly prevented from modifying authoritative tables (`stats`, `xp_events`, `tasks`, `workouts`, `study_sessions`, `user_achievements`) directly.
* **Server-Authoritative Progression:** **PASS** — All XP, stat advancement, rank progression, and achievements occur exclusively through validated `SECURITY DEFINER` RPCs.
* **Cross-User Isolation:** **PASS** — Zero cross-user read or write leaks observed under real Supabase client sessions.
* **Production Protection:** **PASS** — Zero modifications made to production project `<PRODUCTION_PROJECT_REF>`.
