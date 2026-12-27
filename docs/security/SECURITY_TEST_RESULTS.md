# Phase 4 Security Verification & Test Results

> [!NOTE]
> **Historical Snapshot (Superseded):** This report records the pre-staging Phase 4 local/PGlite baseline (`39/39` tests, prior to Phase 4B staging migration apply, Phase 4C live staging checks, and Phase 5C tests). For the reconciled release status across local, PGlite, live staging, and browser verification, see [`docs/release/PRE_PR_FINAL_AUDIT.md`](../release/PRE_PR_FINAL_AUDIT.md).

**Branch:** `redesign/pixel-rpg-v1`  
**Verification Scope:** Local application build/unit tests (`node --test`, `tsc`, `eslint`, `next build`) and disposable in-process PostgreSQL execution (`@electric-sql/pglite` running `supabase/migrations/0001` through `0012` verbatim with simulated Supabase `auth` claims and `anon` / `authenticated` roles).  
**Live Supabase Staging / Production Status:** **Not executed against live Supabase staging or production** (explicitly prohibited during Phase 4 before review).

---

## 1. Execution Summary

| Check | Environment | Command | Observed Result |
| :--- | :--- | :--- | :--- |
| Full test suite (unit + SQL security) | Local Node.js + Disposable Postgres (`PGlite`) | `npm test` (`node --test tests/evolvr-redesign/*.test.*`) | **39/39 passing, 0 failed, 0 skipped** (`duration_ms 13212ms`) |
| TypeScript typecheck | Local Node.js | `npx tsc --noEmit --incremental false` | **0 errors** |
| ESLint check | Local Node.js | `npm run lint` | **0 errors, 0 warnings** |
| Next.js production build | Local Node.js (`Turbopack`) | `npm run build` | **Compiled & statically generated 13/13 pages cleanly** |
| Live Supabase staging/prod migration | Remote Supabase | *(Not run — gated on review)* | **Pending staging approval** |

---

## 2. Database Security & Data Integrity Tests (`tests/evolvr-redesign/db-security.test.mjs`)

All four SQL integration test groups execute against a fresh in-memory PostgreSQL engine (`@electric-sql/pglite` with `pgcrypto` & `uuid_ossp` extensions) loaded with migrations `0001` through `0012` verbatim.

### 2.1 Direct DML Blocking (`authenticated` role) — **VERIFIED (Disposable Postgres)**
Verified that executing direct SQL/PostgREST mutations under `SET LOCAL ROLE authenticated` with a signed-in JWT `request.jwt.claim.sub` rejects with `permission denied` / RLS error across all authoritative tables:
- `stats` (`INSERT`, `UPDATE`, `DELETE`) — blocked
- `xp_events` (`INSERT`, `UPDATE`, `DELETE`) — blocked
- `tasks` direct `INSERT` — blocked
- `task_logs` direct `INSERT` — blocked
- `workouts` direct `INSERT` — blocked
- `workout_exercises` direct `INSERT` — blocked
- `study_sessions` direct `INSERT` — blocked
- `exercise_ranks` direct `INSERT`/`UPDATE` — blocked
- `subject_ranks` direct `INSERT`/`UPDATE` — blocked
- `personal_records` direct `INSERT` — blocked
- `user_achievements` direct `INSERT` — blocked
- `achievements` direct `INSERT` — blocked
- `ladder_tiers` direct `UPDATE` — blocked
- `daily_presence` direct `INSERT` — blocked
- `progression_idempotency` direct `SELECT` — blocked
- `profiles` column-level `UPDATE` restriction — updating `created_at` raises `permission denied`; updating `display_name` & `timezone` succeeds while invalid `'Mars/Olympus'` automatically normalizes to `'UTC'`.

### 2.2 Anonymous Rejection & Cross-User Isolation — **VERIFIED (Disposable Postgres)**
- `anon` role rejected on `SELECT * FROM stats`, `create_task()`, and `record_daily_presence()`.
- User A's `tasks` and `workouts` return `0` rows when queried by User B.
- User B attempting to invoke `complete_task(userA_task_id)`, `deactivate_task(userA_task_id)`, `profile_current_streak(userA)`, `user_local_date(userA)`, or `check_and_unlock_achievements(userA)` is rejected (`Task not found` / `Forbidden`).

### 2.3 Idempotency, One-Off Quests, Zero-Effort Blocking & Safe Undo — **VERIFIED (Disposable Postgres)**
- **Idempotent replay (`complete_task`, `add_workout`):** Repeating an identical `p_request_id` returns the exact cached receipt (`xpGained`, `workoutId`, etc.) without incrementing `stats.xp` or creating duplicate rows.
- **One-off quest non-repeatability:** Moving `completed_at` & `log_date` back by 2 days and re-calling `complete_task()` with a fresh `p_request_id` rejects with `Quest already completed`; `stats.xp` remains at the original `30`.
- **Zero-effort activity rejection (`0 XP`, `counts_as_action = false`):**
  - `add_workout` with `duration = 0` -> `xpGained = 0`
  - `add_workout` with `0` valid reps -> `xpGained = 0`
  - `add_study_session` with `duration = 3` (`< 5` min) -> `xpGained = 0`
  - `profile_current_streak` does not advance on zero-effort rows (`0`).
- **Bounds & atomic rollback:** `duration = 700` and `weight = 5000 kg` raise validation errors (`between 0 and 600`, `weight must be between`) cleanly with zero partial workout rows inserted.
- **XP caps & subject LP fix:** 18-set heavy workout caps cleanly at `300 XP`; `120`-minute study session awards `60 XP` (`round(120/2)`) and advances `subject_ranks` on first log; `480`-minute study session caps at `180 XP`.
- **Soft archive & immutable `xp_events` ledger:** `archive_recent_workout()` and `archive_recent_study_session()` preserve original `xp_events` rows, append a compensating negative `'adjustment'` event, deduct `stats.xp`, and reject repeated archive attempts (`Workout not found`).

### 2.4 Timezones, DST Transitions & Presence Isolation — **VERIFIED (Disposable Postgres)**
- `validate_iana_timezone()` accepts `'Asia/Kolkata'` and `'America/New_York'`, and falls back to `'UTC'` on `'Invalid/Zone'`.
- Verified `'2026-11-11T19:30:00Z'` maps to `'2026-11-12'` in `'Asia/Kolkata'` vs `'2026-11-11'` in `'UTC'`, and verified `'America/New_York'` spring-forward (`2026-03-08 03:30`) / fall-back (`2026-11-01 01:30`).
- `sync_user_timezone('Asia/Kolkata')` + `record_daily_presence('Asia/Kolkata')` stores presence cleanly with `0 XP`, and consecutive rows in `daily_presence` alone yield `profile_current_streak = 0`.

---

## 3. Pre-Production Checklist (Not Yet Executed Against Live Supabase)
1. Apply `supabase/migrations/0012_security_timezone_hardening.sql` to staging first.
2. Verify PostgREST reloads the updated RPC parameter lists cleanly (`create_task`, `deactivate_task`, `complete_task`, `add_workout`, `add_study_session`).
3. Smoke-test signed-in quest completion, workout creation, study session logging, and timezone sync in staging before production rollout.
