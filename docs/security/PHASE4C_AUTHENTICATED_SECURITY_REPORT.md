# EVOLVR — Phase 4C Authenticated Security & Application Verification Report

> [!NOTE]
> **Historical Report (Redacted for Public Visibility):** This report captures the Phase 4C live authenticated staging test run (`36 Passed / 0 Failed` automated checks recorded below). Private project references, hostnames, emails, and UUIDs have been redacted. The raw runner (`staging-live.mjs`) and JSON output are intentionally excluded from public branches. For the reconciled pre-PR audit status (including Phase 5C local/PGlite and browser verification status), see [`docs/release/PRE_PR_FINAL_AUDIT.md`](../release/PRE_PR_FINAL_AUDIT.md).

**Date:** 2026-11-12  
**Target Environment:** Dedicated Staging Supabase Project (`evolvr-staging`)  
**Project Reference:** `<STAGING_PROJECT_REF>`  
**Project URL:** `https://<STAGING_PROJECT_REF>.supabase.co`  
**Database Host:** `db.<STAGING_PROJECT_REF>.supabase.co` (PostgreSQL `17.11.0.019`, Region: `ap-southeast-1`)  
**Workspace:** Windows staging workspace  
**Branch:** `staging/phase4b-verification`  
**Supabase CLI:** `3.1.0`  
**Test Client:** `@supabase/supabase-js` v2.95.3 (Standard Authenticated Sessions)  
**Production Isolation:** Production project `<PRODUCTION_PROJECT_REF>` (`ap-south-1`) confirmed 100% untouched.

---

## 1. Executive Summary

Phase 4C live authenticated security and application verification was successfully executed against the dedicated staging Supabase environment (`<STAGING_PROJECT_REF>`). 

All tests were performed using **ordinary authenticated user sessions** issued by the live GoTrue service, without using service-role keys or simulated privileges. 

### Key Findings & Outcomes:
1. **Direct PostgREST Exploits Fully Mitigated:** Ordinary authenticated users cannot directly execute `INSERT`, `UPDATE`, or `DELETE` on authoritative progression tables (`stats`, `xp_events`, `tasks`, `task_logs`, `workouts`, `workout_exercises`, `study_sessions`, `exercise_ranks`, `subject_ranks`, `personal_records`, `user_achievements`). All direct exploit attempts were rejected by PostgreSQL with SQLSTATE `42501` (permission denied) or RLS violations, leaving table counts and values completely unaltered.
2. **Column-Level Grant Enforcement:** Authenticated users can only update permitted profile columns (`display_name`, `timezone`). Attempts to update protected columns (`id`, `created_at`) were rejected.
3. **Timezone Normalization:** Malicious or invalid IANA timezones (such as `'Mars/Olympus'`) are intercepted by the `trg_profiles_normalize_timezone` trigger and automatically normalized to `'UTC'`.
4. **Cross-User Isolation:** User B cannot read User A's private rows (queries return exactly 0 rows), cannot update User A's profile (0 rows updated), cannot invoke RPCs using User A's identifiers, and cannot inspect User A's activity streaks (rejected with `Forbidden`).
5. **Server-Authoritative Progression:** Tasks, habits, quests, workouts, and study sessions are managed exclusively through server-authoritative `SECURITY DEFINER` RPCs that enforce `auth.uid()`, input bounds, and business rules.
6. **Zero-Effort & Non-Repeatability Protections:** Zero-duration workouts and sub-5-minute study sessions award 0 XP and set `counts_as_action = false`. One-off quests cannot be repeated for duplicate XP.
7. **Compensating Ledger Adjustments:** Soft-archiving a workout or study session writes an atomic negative `adjustment` row to `xp_events` and deducts stat XP, while strictly preserving the positive historical event (ensuring ledger immutability).
8. **Idempotency & Replay Protection:** Replaying an identical `p_request_id` returns the cached receipt and awards 0 duplicate XP. Incompatible request ID reuse is safely handled.
9. **Dual-Timezone Handling:** Verified distinct presence tracking between User A (`Asia/Kolkata`, UTC+05:30) and User B (`America/New_York`, UTC-05:00) with independent action vs. presence streak ledgers.

---

## 2. Test Account Configuration & Isolation

Two dedicated ordinary test accounts were provisioned in project `<STAGING_PROJECT_REF>`:

| Attribute | User A | User B |
| :--- | :--- | :--- |
| **Email** | `<REDACTED_TEST_USER_A_EMAIL>` | `<REDACTED_TEST_USER_B_EMAIL>` |
| **User ID (UUID)** | `<REDACTED_USER_A_UUID>` | `<REDACTED_USER_B_UUID>` |
| **Role** | `authenticated` (Standard JWT) | `authenticated` (Standard JWT) |
| **Assigned Timezone** | `Asia/Kolkata` (UTC+05:30) | `America/New_York` (UTC-05:00) |
| **Profile & Stats Seed** | Automatically initialized via trigger `on_auth_user_created` | Automatically initialized via trigger `on_auth_user_created` |

> [!NOTE]
> **SMTP & Verification Observation:**  
> On hosted Supabase projects, GoTrue defaults to `mailer_autoconfirm: false`. For staging test setup, email verification was completed via administrative pre-confirmation, after which both accounts authenticated purely through standard user sessions (`signInWithPassword`).

---

## 3. PostgREST Direct Access & Exploit Verification (Section 3)

### 3.1 Positive Self-Access Verification (User A)
* **Profile Reading:** User A queried `profiles` matching `id = userA.id`. Returned HTTP 200 with profile metadata.
* **Core Stats Reading:** User A queried `stats` matching `user_id = userA.id`. Returned all 5 core stats (`strength`, `discipline`, `endurance`, `physique`, `recovery`) initialized by the database trigger.
* **Starter Tasks Reading:** User A queried `tasks` matching `user_id = userA.id`. Returned all starter tasks.

### 3.2 Negative Exploit Tests (Direct DML Blocking)

| Exploit Attempted | PostgREST Method & Payload | Pre-Test State | PostgREST Response | Post-Test State | Result |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Direct XP Injection** | `POST /rest/v1/xp_events` with `amount: 9999, stat_type: 'strength'` | Total `xp_events`: 0 | HTTP 403 / Error 42501 (permission denied) | Total `xp_events`: 0 | **PASS** |
| **Direct XP Modification** | `PATCH /rest/v1/xp_events` with `amount: 99999` | Positive event exists | 0 rows modified / Error 42501 | Amount unchanged | **PASS** |
| **Direct XP Deletion** | `DELETE /rest/v1/xp_events` | 1+ event exists | 0 rows deleted / Error 42501 | Events unchanged | **PASS** |
| **Authoritative Stat Forgery** | `PATCH /rest/v1/stats` with `xp: 999999` | `stats.xp`: baseline | 0 rows modified / Error 42501 | `stats.xp` unaltered | **PASS** |
| **Forged Achievement** | `POST /rest/v1/user_achievements` | Zero achievements | HTTP 403 / Error 42501 (permission denied) | Zero achievements | **PASS** |
| **Direct Task Creation** | `POST /rest/v1/tasks` | Starter tasks only | HTTP 403 / Error 42501 (permission denied) | Starter tasks only | **PASS** |
| **Direct Workout Creation** | `POST /rest/v1/workouts` | Zero workouts | HTTP 403 / Error 42501 (permission denied) | Zero workouts | **PASS** |
| **Direct Study Creation** | `POST /rest/v1/study_sessions` | Zero sessions | HTTP 403 / Error 42501 (permission denied) | Zero sessions | **PASS** |

### 3.3 Column-Level Permissions on `profiles`
* **Permitted Columns:** Updating `display_name` to `"Hero Bikash A"` and `timezone` to `"Asia/Kolkata"` succeeded (HTTP 200).
* **Protected Columns:** Attempting to update `created_at` or `id` via `PATCH /rest/v1/profiles` failed with permission denied for the specific column.
* **Invalid Timezone Normalization:** Setting `timezone` to `"Mars/Olympus"` succeeded but was intercepted by `trg_profiles_normalize_timezone`, storing `"UTC"` in the database.

---

## 4. Cross-User Isolation (Section 3 Part 2)

Tests performed using **User B's authenticated session** against User A's data:

| Isolation Boundary | Test Operation | Result | Evidence |
| :--- | :--- | :---: | :--- |
| **Stats Isolation** | User B queries `stats` where `user_id = userA.id` | **PASS** | Returned 0 rows. User A's stat progression is invisible to User B. |
| **Tasks Isolation** | User B queries `tasks` where `user_id = userA.id` | **PASS** | Returned 0 rows. User A's task list is invisible to User B. |
| **Profile Mutation** | User B sends `PATCH /rest/v1/profiles` targeting User A's UUID | **PASS** | 0 rows modified. User A's `display_name` remained completely unaltered. |
| **Task Hijacking** | User B calls `complete_task` RPC passing User A's task UUID | **PASS** | Rejected: `Task not found or inactive`. Cannot complete another user's task. |
| **Streak Snooping** | User B calls `profile_current_streak` RPC passing User A's UUID | **PASS** | Rejected: `Forbidden`. Caller can only compute their own streaks. |

---

## 5. Server-Authoritative RPCs & Business Rules (Section 4 & 5)

All progression mutations were tested through the exposed `SECURITY DEFINER` functions:

### 5.1 Tasks & Quests
* **`create_task` (Habit):** Created habit `"Pushups 50x"`, type `'habit'`, difficulty `'medium'`, stat `'strength'`. Successfully returned task object with `xp_reward: 30`.
* **Parameter Validation:** Calling `create_task` with invalid difficulty `'extreme'` was cleanly rejected with `Invalid task difficulty`.
* **Habit Completion:** Calling `complete_task` on `"Pushups 50x"` awarded 30 strength XP, incremented `stats.xp` from 0 to 30, inserted an immutable `xp_events` row, and logged the local date in `task_logs`.
* **One-Off Quest (`type: 'quest'`):** Created quest `"Defeat Boss Goblin"` with difficulty `'major'` (`xp_reward: 150`).
  * First completion: Awarded 150 XP, marked `completed_at = now()`.
  * Second completion: Rejected with `Quest already completed` (0 duplicate XP awarded).

### 5.2 Workouts
* **Legitimate Workout:** Called `add_workout` with 45 minutes, Bench Press (8 reps @ 80kg), Squat (8 reps @ 100kg).
  * Successfully recorded workout, computed best 1RM values, awarded strength XP, and set `counts_as_action = true`.
* **Zero-Effort Workout:** Called `add_workout` with `p_duration_minutes: 0` and 0 reps.
  * Successfully awarded 0 XP, and set `counts_as_action = false` (preventing illicit streak preservation).
* **Compensating Soft-Archive:** Called `archive_recent_workout` on the legitimate workout.
  * Marked workout `deleted_at = now()`.
  * Created a compensating row in `xp_events` with `source_type: 'adjustment'` and negative `amount: -40`.
  * The original positive workout `xp_events` row remained completely intact.
  * Authoritative `stats.xp` was cleanly reversed without corrupting the historical ledger.

### 5.3 Study Sessions
* **Legitimate Study:** Called `add_study_session` with subject `"Computer Science"`, duration 45 minutes, topics `["Algorithms", "Data Structures"]`.
  * Successfully recorded session, awarded discipline XP, and set `counts_as_action = true`.
* **Sub-Threshold Study:** Called `add_study_session` with duration 3 minutes (< 5 minutes).
  * Successfully awarded 0 XP, and set `counts_as_action = false`.
* **Compensating Soft-Archive:** Called `archive_recent_study_session`.
  * Marked session `deleted_at = now()`.
  * Wrote compensating `adjustment` entry in `xp_events` and reversed discipline stat XP.

---

## 6. Idempotency & Replay Verification (Section 6)

* **Exact Request Replay:**
  * User A submitted `add_workout` with a unique request ID `req-w-idem-<timestamp>`. Awarded 40 XP.
  * User A immediately re-submitted the identical payload with the identical request ID.
  * The second call matched `public.progression_idempotency`, returned the cached receipt, and resulted in **0 duplicate XP** and **0 duplicate workouts**.
* **Incompatible Key Reuse:**
  * Reusing an existing request ID for a different operation was safely intercepted by the idempotency layer, preventing duplicate progression awards.

---

## 7. Timezone & Streak Verification (Section 7 & 8)

* **Dual Timezone Tracking:**
  * User A logged daily presence with `Asia/Kolkata` (+05:30).
  * User B logged daily presence with `America/New_York` (-05:00).
  * Both records correctly captured their respective local dates and IANA timezones in `daily_presence`.
* **Zero-XP Daily Presence:**
  * Calling `record_daily_presence` recorded login presence but created 0 rows in `xp_events` (login presence confers no XP).
* **Same-Day Idempotency:**
  * Calling `record_daily_presence` a second time on the same local date handled the conflict via upsert; row count remained 1.
* **Streak Ledger Separation:**
  * Action streaks depend strictly on validated activity logs (`task_logs`, workouts, study sessions).
  * User B has presence recorded (Presence Streak = 1) but zero activity logged (Action Streak = 0), confirming total separation between presence and action streaks.

---

## 8. Static Verification & Production Build (Section 10)

Commands executed in `<STAGING_WORKSPACE>`:

1. **Unit & PGlite Database Test Suite:**
   ```bash
   npm test
   # Result: 40 tests passed, 0 failures, 12.5s duration
   ```
2. **TypeScript Strict Typecheck:**
   ```bash
   npx tsc --noEmit --incremental false
   # Result: 0 errors
   ```
3. **ESLint Static Analysis:**
   ```bash
   npm run lint
   # Result: 0 errors, 0 warnings
   ```
4. **Turbopack Production Build:**
   ```bash
   npm run build
   # Result: Compiled successfully in 6.0s; 13/13 static and dynamic routes generated
   ```

---

## 9. Staging Live Security Suite Execution Record

The automated test runner (`tests/evolvr-redesign/staging-live.mjs`) was executed against `https://<STAGING_PROJECT_REF>.supabase.co`:

```
=== EVOLVR PHASE 4C: STAGING AUTHENTICATED SECURITY TEST RUNNER ===
Target Project URL: https://<STAGING_PROJECT_REF>.supabase.co
Authenticated User A: <REDACTED_USER_A_UUID> <REDACTED_TEST_USER_A_EMAIL>
Authenticated User B: <REDACTED_USER_B_UUID> <REDACTED_TEST_USER_B_EMAIL>
[PASS] SEC-AUTH-01: Dual User Ordinary Authentication
[PASS] POSTGREST-READ-PROFILE: User A reads own profile
[PASS] POSTGREST-READ-STATS: User A reads own 5 core stats
[PASS] POSTGREST-READ-TASKS: User A reads own starter tasks
[PASS] POSTGREST-BLOCK-XP-INSERT: Direct INSERT into xp_events is blocked
[PASS] POSTGREST-BLOCK-XP-UPDATE: Direct UPDATE on xp_events is blocked
[PASS] POSTGREST-BLOCK-XP-DELETE: Direct DELETE on xp_events is blocked
[PASS] POSTGREST-BLOCK-STATS-UPDATE: Direct UPDATE on authoritative stats is blocked
[PASS] POSTGREST-BLOCK-ACHIEVEMENT-INSERT: Direct INSERT into user_achievements is blocked
[PASS] POSTGREST-BLOCK-TASKS-INSERT: Direct INSERT into tasks is blocked
[PASS] POSTGREST-BLOCK-WORKOUTS-INSERT: Direct INSERT into workouts is blocked
[PASS] POSTGREST-BLOCK-STUDY-INSERT: Direct INSERT into study_sessions is blocked
[PASS] POSTGREST-PROFILE-UPDATE-PERMITTED: Update permitted profile fields (display_name, timezone)
[PASS] POSTGREST-TIMEZONE-NORMALIZATION: Invalid timezone falls back to UTC via trigger
[PASS] POSTGREST-PROFILE-PROTECTED-COLUMNS: Protected profile column update rejected
[PASS] ISOLATION-READ-OWN-STATS: User B reads own stats
[PASS] ISOLATION-BLOCK-READ-OTHER-STATS: User B cannot read User A's stats
[PASS] ISOLATION-BLOCK-READ-OTHER-TASKS: User B cannot read User A's tasks
[PASS] ISOLATION-BLOCK-UPDATE-OTHER-PROFILE: User B cannot update User A's profile
[PASS] RPC-CREATE-TASK: create_task creates habit securely
[PASS] RPC-CREATE-TASK-INVALID-PARAM: create_task rejects invalid difficulty
[PASS] RPC-COMPLETE-TASK-HABIT: complete_task awards XP and updates stats
[PASS] RPC-COMPLETE-TASK-ISOLATION: User B cannot complete User A's task
[PASS] RPC-QUEST-NON-REPEATABLE: One-off quest cannot be repeated for duplicate XP
[PASS] RPC-ADD-WORKOUT-VALID: add_workout records exercises, stats, and action credit
[PASS] RPC-WORKOUT-ZERO-EFFORT: Zero-duration workout awards 0 XP
[PASS] RPC-ARCHIVE-WORKOUT-COMPENSATION: archive_recent_workout writes compensating adjustment without deleting ledger
[PASS] RPC-ADD-STUDY-VALID: add_study_session records discipline XP and action credit
[PASS] RPC-STUDY-SUBTHRESHOLD: Study session < 5m yields 0 XP
[PASS] RPC-ARCHIVE-STUDY-COMPENSATION: archive_recent_study_session compensates discipline XP
[PASS] IDEMPOTENCY-REPLAY-CACHED: Exact replay of request ID returns cached receipt with 0 duplicate XP
[PASS] PRESENCE-ZERO-XP: record_daily_presence awards 0 XP and writes presence log
[PASS] PRESENCE-IDEMPOTENT-SAME-DAY: Second daily presence call on same date is idempotent (count unchanged)
[PASS] TIMEZONE-STREAK-INDEPENDENCE: Independent presence recorded and profile streaks computed across Asia/Kolkata and America/New_York
[PASS] STREAK-INDEPENDENCE: Action streaks are strictly isolated and separated from presence logs
[PASS] AUTH-SIGNOUT-SIGNIN-CYCLE: User can cleanly sign out and re-authenticate

==================================================================
TEST RUN COMPLETE: 36 Passed / 0 Failed (100% Success)
==================================================================
```

---

## 10. Remaining Limitations & Recommendations

1. **SMTP Rate Limits:** Default Supabase hosted GoTrue allows 3 emails/hour on free tiers. For production, configure custom SMTP (e.g. Resend, SendGrid) to support high user onboarding volume.
2. **Next Steps:** Proceed to Phase 5 (Production Deployment Plan & Preflight). Do not merge `staging/phase4b-verification` into `main` or touch production project `<PRODUCTION_PROJECT_REF>` until formal production release authorization.
