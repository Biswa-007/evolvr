# Evolvr Progression System Audit (`Phase 3`)

> **Status:** Read-only architecture audit against branch `redesign/pixel-rpg-v1` at checkpoint `228e3cd` (preserving `0a44783`).  
> **Scope:** Source-verified behavior across `src/lib/*`, `src/components/progress/*`, `src/lib/supabase/*`, and `supabase/migrations/0001`–`0011`. No application code, database schema, or XP records were altered.

---

## 1. Executive Summary

Evolvr already has a working PostgreSQL-backed XP ledger (`xp_events`), aggregate stat table (`stats`), habit/quest tracker (`tasks`, `task_logs`), strength ladder (`workouts`, `workout_exercises`, `exercise_ranks`, `personal_records`), focus ladder (`study_sessions`, `subject_ranks`), achievements catalog (`achievements`, `user_achievements`), and a locally authored presence migration (`0011_daily_presence.sql`, not yet applied in Supabase).

However, inspecting the actual SQL and TypeScript reveals **nine structural, security, and mathematical issues** that prevent the current implementation from serving as a cheat-resistant, multi-year, five-attribute RPG economy:

1. **Client-writable progression tables (`0005_rls.sql`):** Because `0007` and `0008` progression RPCs were defined as `SECURITY INVOKER`, RLS allows authenticated users to `UPDATE stats`, `INSERT xp_events`, `INSERT task_logs`, `INSERT/UPDATE exercise_ranks`, `INSERT/UPDATE subject_ranks`, `INSERT personal_records`, and `INSERT user_achievements` directly through PostgREST.
2. **Legacy attribute schema mismatch:** The database enforces `'strength' | 'discipline' | 'endurance' | 'physique' | 'recovery'`, whereas the target RPG model uses `'strength' | 'endurance' | 'dexterity' | 'intellect' | 'discipline'`. Existing `add_workout` routes 100% of workout XP to `strength`; `add_study_session` routes 100% of study XP to `discipline`.
3. **Unreachable late-game curve:** Legacy per-stat `round(100 * n^1.5)` combined with `characterLevel = floor(avg(5 stat levels))` requires `3,447,565` balanced XP (~37.8 years at `250 XP/day`) to reach Character Level 50.
4. **No idempotency or input upper bounds in activity RPCs:** `add_workout` and `add_study_session` have no request deduplication key, no max XP/duration caps, and award `40 XP` or `15 XP` even for zero-effort entries (`0` minutes / trivial sets).
5. **Subject ladder first-log bug (`0007` lines 287–290):** Logging a brand-new subject awards a flat `10 LP` regardless of `p_duration_minutes`.
6. **Repeatable one-off quests:** `complete_task` only blocks same-day replay (`log_date = current_date`) and never deactivates `type = 'quest'` rows, allowing quests to be farmed daily.
7. **UTC vs. local timezone drift:** `0004_streaks.sql`, `0007_rpc_functions.sql`, `0009_analytics.sql`, and `src/lib/supabase/queries.ts` slice `current_date` / `new Date().toISOString().slice(0, 10)` in UTC, while `src/lib/supabase/journey.ts` and `src/lib/date-keys.ts` bucket `xp_events` in the user's IANA timezone.
8. **Orphaned ledger entries on delete:** `0005_rls.sql` allows `DELETE` on `workouts` and `study_sessions`, removing underlying sessions and shrinking `is_active_on()` streak history while leaving `xp_events` and `stats.xp` intact.
9. **Client-local avatar state & client-side optimistic drift:** `AvatarProvider.tsx` stores cosmetic choice (`male`/`female`) strictly in `localStorage`, and `store.ts` (`addWorkout` / `addStudySession`) updates partial Zustand slices without refreshing streaks, `dailyXpHistory`, or full `achievements` state.

---

## 2. Current End-to-End Progression Architecture

```mermaid
flowchart TD
    subgraph Client["Next.js Client (Browser)"]
        UI["UI Pages (/ /habits /gym /study /profile /analytics)"]
        Zustand["Zustand Store (src/lib/store.ts)"]
        XPE["src/lib/xp-engine.ts"]
        Queries["src/lib/supabase/queries.ts + journey.ts"]
        Avatar["AvatarProvider (localStorage only)"]
    end

    subgraph Supabase["Supabase PostgreSQL (Migrations 0001-0010 Live, 0011 Pending)"]
        Tasks["tasks + task_logs (UTC current_date)"]
        Workouts["workouts + workout_exercises + exercise_ranks + personal_records"]
        Study["study_sessions + subject_ranks"]
        Ledger["xp_events (append-only) + stats (mutable aggregate)"]
        Ach["achievements + user_achievements"]
        RPC["SECURITY INVOKER RPCs: complete_task, add_workout (0008), add_study_session"]
        Presence["0011 Pending: daily_presence + record_daily_presence (SECURITY DEFINER)"]
    end

    UI -->|"completeTask / addWorkout / addStudySession"| Zustand
    Zustand -->|"supabase.rpc(...)"| RPC
    RPC -->|"RLS allows direct client identity writes"| Tasks & Workouts & Study & Ledger & Ach
    Queries -->|"REST SELECT + UTC date filters"| Tasks & Workouts & Study & Ledger & Ach
    Queries -->|"IANA TZ bucketing of created_at"| Ledger
    UI --> XPE
    UI --> Avatar
    UI -.->|"Best-effort RPC (404 until 0011 applied)"| Presence
```

---

## 3. Verified Implementation Audit by Subsystem

### 3.1 Math & Curves (`src/lib/xp-engine.ts`, `0003_math_functions.sql`, `src/lib/core-attributes.ts`)

| Mechanism | Implemented Formula / Rule | Location | Status |
|---|---|---|---|
| Per-stat level cost | `xp_required_for_level(n) = round(100 * n^1.5)` | `xp-engine.ts:4-6`, `0003:5-11` | Active in UI & DB (tested in `xp-engine.test.mjs`) |
| Character level | `greatest(1, floor(avg(stat_levels)))` across all 5 `stats` rows | `xp-engine.ts:39-43`, `0003:77-85` | Active; vulnerable to missing/newly added 0-XP rows |
| Character rank tiers | `Novice` (1–5), `Iron Disciple` (6–10), `Bronze Hunter` (11–20), `Silver Warrior` (21–35), `Gold Titan` (36–50), `Ascended Alpha` (51+) | `xp-engine.ts:25-37`, `0003:60-73` | Active in UI & DB |
| Task reward table | `small = 10`, `medium = 30`, `hard = 75`, `major = 150` | `xp-engine.ts:61-66`, `queries.ts:115`, `0010:15-22` | DB `CHECK` constraint enforces difficulty-to-XP match on `tasks` |
| Planned core-attribute module | Keys `STR/END/DEX/INT/DIS`, Hamilton integer split (`ACTIVITY_XP_SPLITS`), linear curve `100 + 25*(L-1)` | `src/lib/core-attributes.ts:1-158` | **Pure planning module only**; unused at runtime and unbacked by SQL |
| Slacking detection constants | `DAILY_XP_MINIMUM = 50`, `countConsecutiveSlackDays`, `slackSeverity` | `xp-engine.ts:94-120`, `store.ts:414-417` | UI banner removed in `0a44783`; dead exports remain |

### 3.2 Task, Workout & Study Completion Flows (`0007_rpc_functions.sql`, `0008_ranking_overhaul.sql`, `store.ts`)

#### A. Habits & Quests (`complete_task(p_task_id uuid)`)
1. Verifies `auth.uid()` is non-null and owns the task (`tasks where id = p_task_id and user_id = v_user_id`).
2. Checks `task_logs` for `(task_id = p_task_id and log_date = current_date)`. Raises `'Task already completed today'` on same-day collision; relies on `unique (task_id, log_date)` constraint in `0002_tables.sql:55`.
3. Snapshots prior stat XP (`v_old_xp`), stat level, character level, and rank; inserts `task_logs`; increments `stats.xp += v_task.xp_reward`; inserts `xp_events` (`source_type = 'task'`, `source_id = p_task_id`).
4. Calls `check_and_unlock_achievements(v_user_id)`.
5. **Observed gaps:**
   - **Never checks `tasks.is_active`** — deactivated tasks can still be completed by ID via direct RPC call.
   - **Never distinguishes `quest` from `habit`** — `tasks.type = 'quest'` is never retired/marked permanently completed, so quests reset every UTC midnight.
   - **`tasks_update_own` policy (`0005:46`)** lets a user mutate a task's `difficulty`, `xp_reward` (as long as both match `0010`), `type`, or `stat_type` right before calling `complete_task`, distorting historical attribution.
   - **No daily task count or XP cap** — users can create arbitrarily many `'major'` (`150 XP`) tasks per day.
   - **`store.ts:296-309`** updates `stats[statType]` and `tasks` locally, increments `streak` only for `type === "habit"`, and refreshes `fetchStreaks()` **only** if `rankChanged` is true. Adding XP without ranking up leaves `currentStreak` / `longestStreak` stale until page reload.

#### B. Strength Workouts (`add_workout(p_name, p_duration_minutes, p_exercises)`)
Redefined in `0008_ranking_overhaul.sql:60-206`:
1. Inserts one `workouts` row (`workout_date` defaults to `current_date`) and N `workout_exercises` rows (`sets jsonb`).
2. For each exercise:
   - Parses `sets` JSON array: computes Epley 1RM (`weight * (1 + reps / 30.0)`) when `weightType = 'kg'` and sums `reps`.
   - Looks up `exercise_ranks` case-insensitively (`lower(exercise_name)`), inserting `('Wood', division=3, lp=0)` if absent.
   - Computes ladder LP via `compute_workout_lp_gain(v_best_1rm, v_existing.best_estimated_1rm, v_total_reps)`:
     - Bodyweight fallback: `least(10, greatest(2, round(total_reps / 5.0)))` LP.
     - First weighted entry: `15` LP.
     - `ratio > 1.0` (new 1RM PR): `least(60, 25 + round((ratio - 1) * 200))` LP.
     - `ratio >= 0.95`: `10` LP; `ratio >= 0.85`: `5` LP; `< 0.85`: `2` LP.
   - Updates `exercise_ranks` via `advance_ladder()` (100 LP per division/tier; capped at `'Olympian'`, `99 LP`) and inserts into `personal_records` if `v_best_1rm > v_existing.best_estimated_1rm`.
3. **XP formula:** `v_xp_gain := greatest(40, v_total_sets * 18)` credited **100% to `strength`**.
4. **Observed gaps:**
   - **No upper bound on XP or sets** and **no validation of negative/NaN/unrealistic weight or rep values** (`weight = -10` or `weight = 99999` is accepted; `0` reps still gives `>= 40 XP`).
   - **No idempotency key** (`client_request_id` missing) -> network retries insert duplicate workouts & XP.
   - **Store mismatch (`store.ts:345`):** Client store hardcodes `strength: { xp: ... }` instead of `result.statType` and never refreshes `dailyXpHistory`, `streaks`, or `achievements` list (only banner toast).
   - **Modality blind spot:** No cardio, sport, or mobility distinction exists; running/football logged in workouts would still route 100% to `strength`.

#### C. Study Sessions (`add_study_session(p_subject, p_duration_minutes, p_topics, p_notes)`)
Defined in `0007_rpc_functions.sql:214-313`:
1. Inserts into `study_sessions` (`session_date` defaults to `current_date`).
2. **XP formula:** `v_xp_gain := greatest(15, round(duration_minutes / 2.0))` credited **100% to `discipline`** (should be primarily `intellect` in Phase 3+).
3. **Subject ladder update:**
   - Existing subject: gains `round(duration_minutes / 3.0)` LP via `advance_ladder()` and increments `total_hours += duration / 60.0`.
   - **Bug on first-ever log (`0007:287-290`):** New subject row inserts static `lp = 10` regardless of `p_duration_minutes` (a 180-minute first session yields `10 LP` instead of `60 LP`).
4. **Observed gaps:** No duration upper cap (`p_duration_minutes = 10000` awards `5,000 XP`), `0 minutes` still awards `15 XP`, no idempotency key, and `store.ts` does not refresh `streaks` or `dailyXpHistory`.

### 3.3 Achievements, Character Build & Streaks

| System | Current Implementation | Verified Gaps / Inconsistencies |
|---|---|---|
| Achievements (`0006:40-151`) | 6 seeded badges: `first_workout`, `seven_day_streak`, `level_10`, `thirty_day_discipline`, `titan_tier`, `balanced_build` (`min >= 5` and `max - min <= 3`) | `check_and_unlock_achievements` omits `security definer` (`user_achievements` has direct `INSERT` RLS). Unlocks check `profile_longest_streak()` across UTC dates. `balanced_build` uses legacy 5 `stats` levels whereas `character-model.ts` uses `spread <= 2` for `"Balanced Adventurer"`. |
| Action Streak (`0004_streaks.sql`) | Union of `task_logs.log_date`, `workouts.workout_date`, `study_sessions.session_date`. Computed dynamically on read; keeps active if today OR yesterday is present. | Uses PostgreSQL server `current_date` (UTC). Deleting a workout (`0005:57`) silently breaks past streaks while leaving `xp_events` intact. |
| Presence Streak (`0011_daily_presence.sql`, `journey.ts`) | `daily_presence(user_id, presence_date, timezone)` populated by `record_daily_presence(p_timezone)` (`SECURITY DEFINER`, `set search_path = public, pg_temp`, `ON CONFLICT DO NOTHING`, zero XP). Client `computePresenceStreaks()` (`journey-model.ts`) mirrors streak logic in local TZ. | `0011` is authored locally and audited (`supabase/MIGRATION_NOTES.md`), **not yet applied** in Supabase (client falls back cleanly). Action streaks (`0004`) do not yet validate `p_timezone` like `0011`. |
| Radar & 30d History (`BuildRadar.tsx`, `character-model.ts`, `attribute-history.ts`) | Reads current `stats` and subtracts rolling 30-day sum from `xp_events` via `subtractRecentXp()`. | Does not store historical snapshots or check exact level boundaries at `now() - 30 days` in the user's timezone (`since.setDate(since.getDate() - 30)` is 30*24h UTC window, not calendar boundary). |

---

## 4. Security Risk Register (Prioritized)

| Severity | Finding | Exploit / Failure Vector | Remediation Requirement |
|---|---|---|---|
| **Critical** | Client `UPDATE` / `INSERT` allowed on `stats`, `xp_events`, `task_logs`, `exercise_ranks`, `subject_ranks`, `personal_records`, `user_achievements` (`0005_rls.sql`) | Direct PostgREST API calls (`supabase.from('stats').update({xp: 1e6})`) forge arbitrary XP, levels, ranks, PRs, and achievements | Revoke `INSERT`/`UPDATE`/`DELETE` from `authenticated`/`anon` on all progression/ledger tables; convert progression RPCs to hardened `SECURITY DEFINER` with `set search_path = public, pg_temp` |
| **High** | Unbounded RPC inputs (`add_workout`, `add_study_session`) | Passing `duration_minutes = 50000` or 200 synthetic sets or `weight = 99999` mints unlimited XP & instant Olympian ladder tier | Enforce schema constraints (`duration <= 600`, realistic set/weight bounds), soft/hard daily XP caps, and server-side plausibility validation |
| **High** | Missing idempotency keys on mutating RPCs | Double clicks or offline network retries execute `add_workout` / `add_study_session` twice, minting duplicate sessions and XP | Require UUID/text `p_idempotency_key` stored in unique `(user_id, event_key)` ledger / `idempotency_keys` table |
| **Medium** | `tasks` row mutability before completion & non-retiring quests | Updating a `'small'` task to `'major'` right before `complete_task`, creating 50 daily `'major'` tasks, or repeating `'quest'` tasks next day | Lock task `xp_reward`/`difficulty` updates or freeze immutable snapshots on `task_logs`; mark `quest` completed permanently; cap daily custom task XP |
| **Medium** | Destructive `DELETE` on `workouts` & `study_sessions` (`0005_rls.sql`) | Deleting a logged workout removes the workout & breaks historical action streak while keeping granted `xp_events` & `stats.xp` | Replace hard `DELETE` with compensating ledger reversal within a short grace window or disallow deletion after XP finality |
| **Medium** | UTC date vs. IANA timezone skew | Non-UTC users completing habits near local midnight record wrong `log_date`, breaking habit streaks & mismatching Heatmap | Standardize all date derivation on `(timestamptz at time zone validated_tz)::date` stored in `profiles.timezone` |

---

## 5. Audit Conclusions

The existing schema (`xp_events`, `0010_task_xp_integrity.sql`, `0011_daily_presence.sql`) demonstrates strong engineering instincts—specifically the append-only ledger concept, `0010`'s server-enforced task `CHECK`, and `0011`'s `SECURITY DEFINER` + timezone validation pattern. **Phase 3 must generalize `0011`'s security posture to the entire XP economy** while introducing an additive five-core-attribute ledger that preserves every historical `stats` and `xp_events` row untouched.
