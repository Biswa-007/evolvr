# Evolvr Progression Migration & Implementation Plan (`Phase 3`)

> **Scope:** Additive, non-destructive PostgreSQL migration blueprint (`0011` prerequisite -> `0012+`), deterministic legacy preservation & snapshot reconstruction, rollback guarantees, and phased rollout plan with testing requirements.  
> **Constraint:** Blueprint only — **no** `.sql` migration files, application code changes, or database edits were applied in Phase 3.

---

## 1. Migration Sequence Overview

```mermaid
flowchart TD
    M11["Prerequisite: 0011_daily_presence.sql (Authored locally, verify & apply first)"]
    M12["Phase 3A / 0012: Security Hardening & IANA Timezone Sync"]
    M13["Phase 3B / 0013: Core Attribute Schema (core_attributes, core_attribute_xp_events, idempotency_keys) + Dual-Curve Math"]
    M14["Phase 3C / 0014: Authoritative Activity Sessions (Cardio, Sport, Reading, Mobility) + Hardened RPC v2"]
    M15["Phase 3D / 0015: Daily Radar Snapshots, Historical Era Preservation & Cosmetics Loadout"]
    M16["Phase 3E / Client Cutover: TypeScript Parity, Store Sync, Radar Switcher & Legacy Archive UI"]

    M11 --> M12 --> M13 --> M14 --> M15 --> M16
```

---

## 2. Additive Database Blueprint (`0012`–`0015`)

### 2.1 Prerequisite (`0011_daily_presence.sql` — Already Authored)
- Execute the audited checklist in [MIGRATION_NOTES.md](file:///D:/Homework/evolvr/supabase/MIGRATION_NOTES.md): create `public.daily_presence`, verify RLS `SELECT`-only, and enable `record_daily_presence(p_timezone)` (`SECURITY DEFINER`, `set search_path = public, pg_temp`, zero XP).

### 2.2 Phase 3A (`0012_progression_security_and_tz.sql`): Lockdown & Timezone Consistency
1. **Revoke Direct Progression Table Writes (`0005` remediation):**
   - Drop permissive client write policies on `stats` (`stats_update_own`), `xp_events` (`xp_events_insert_own`), `task_logs` (`task_logs_insert_own`), `exercise_ranks`, `subject_ranks`, `personal_records`, and `user_achievements`.
   - Convert `complete_task`, `add_workout`, `add_study_session`, and `check_and_unlock_achievements` to `SECURITY DEFINER SET search_path = public, pg_temp` with explicit `auth.uid()` checks and `REVOKE ALL FROM public, anon; GRANT EXECUTE TO authenticated`.
2. **Prevent Retroactive Ledger Tampering & Delete Orphaning:**
   - Drop `workouts_delete_own` and `study_sessions_delete_own` policies; expose a controlled `delete_recent_activity(...)` RPC supporting soft cancellation or compensating `xp_events` / core reversal within a 15-minute grace window.
3. **Lock Down `tasks` Manipulation:**
   - Replace `tasks_update_own` with a narrow `update_task_title(p_task_id, p_title)` RPC (disallowing in-place difficulty/type swaps on tasks with prior logs), enforce active check (`and is_active = true`) inside `complete_task`, and support retiring `type = 'quest'` upon completion.
4. **IANA Timezone Helper:**
   - Add `resolve_user_local_date(p_user_id uuid, p_ts timestamptz default now())` validating `profiles.timezone` against `pg_catalog.pg_timezone_names` (fallback `'UTC'`). Replace `current_date` calls in `0004_streaks.sql` and `0009_analytics.sql` with validated user local dates.
   - Add `sync_user_timezone(p_timezone text)` called silently on `StoreHydrator` mount.

### 2.3 Phase 3B (`0013_core_attributes_and_curves.sql`): Canonical Ledger & Math Parity
1. **Idempotency Registry:**
   ```sql
   create table if not exists public.idempotency_keys (
     user_id uuid not null references auth.users(id) on delete cascade,
     rpc_name text not null,
     request_key text not null,
     response_payload jsonb not null,
     created_at timestamptz not null default now(),
     primary key (user_id, rpc_name, request_key)
   );
   ```
   - Zero client `INSERT/UPDATE/DELETE`; managed solely inside `SECURITY DEFINER` RPCs.
2. **Core Attributes Aggregate (`public.core_attributes`):**
   - Columns: `(user_id uuid, attribute_key text check (in ('strength','endurance','dexterity','intellect','discipline')), xp integer not null default 0 check (xp >= 0), primary key (user_id, attribute_key))`.
   - RLS: `SELECT` own rows only (`to authenticated using (auth.uid() = user_id)`).
3. **Core Attribute Ledger (`public.core_attribute_xp_events`):**
   - Columns: `id uuid PK`, `user_id`, `event_key text not null`, `source_kind text check (in ('task','habit','workout','run','walk','cycle','sport','study','reading','mobility','legacy_seed','reversal'))`, `source_id uuid`, `attribute_key text check (...)`, `xp_amount integer not null`, `event_date_local date not null`, `occurred_at timestamptz not null default now()`.
   - Constraint: `unique (user_id, event_key, attribute_key)` — guarantees same-event idempotency even without external retry table.
4. **Dual-Curve SQL Functions (`search_path = public, pg_temp`, `immutable`):**
   - `core_global_xp_for_level(p_level integer)`: `round(100 + 35*(L-1) + 1.5*(L-1)^2)::integer`
   - `core_attribute_xp_for_level(p_level integer)`: `round(60 + 20*(A-1) + 0.8*(A-1)^2)::integer`
   - `allocate_core_attribute_xp(p_total_xp integer, p_weights jsonb)` returning `(attribute_key, xp_amount)` using BigInt/numeric largest-remainder tie-breaking in exact order `['strength','endurance','dexterity','intellect','discipline']`.

### 2.4 Phase 3C (`0014_activity_sessions_and_v2_rpcs.sql`): Expanded Modalities
1. **Unified Activity Sessions Table (`public.activity_sessions`):**
   - Captures `modality` (`'run' | 'walk' | 'cycle' | 'sport' | 'reading' | 'mobility'`), `title text`, `duration_minutes integer check (between 1 and 600)`, `distance_km numeric(6,2)`, `intensity text check (in ('easy','moderate','vigorous'))`, `session_date date`, `notes text`, `created_at timestamptz`.
   - RLS: `SELECT` own rows; inserts/updates routed via `log_activity_session(...)` (`SECURITY DEFINER`) checking daily caps (`XP_ECONOMY.md` §3).
2. **Task Extension (`public.tasks`):**
   - Add nullable `core_attribute_key text check (in ('strength','endurance','dexterity','intellect','discipline'))` and `completed_at timestamptz` (for one-off quests), preserving `stat_type` for backward readability.
3. **Updated V2 RPCs (`complete_task_v2`, `add_workout_v2`, `add_study_session_v2`, `log_activity_session`):**
   - Fix `add_study_session` first-time `subject_ranks` bug (`advance_ladder` on `duration_minutes` from session 1).
   - Dual-write or cleanly write to `core_attribute_xp_events` + `core_attributes` + `daily_attribute_snapshots`, evaluate achievements (`balanced_build`, `level_10`, etc.) and cosmetic unlocks inside a single atomic transaction.

### 2.5 Phase 3D (`0015_snapshots_cosmetics_and_backfill.sql`): Radar Snapshots, Cosmetics & Provenance Seed
1. **Radar Snapshot Table (`public.daily_attribute_snapshots`):**
   - `(user_id uuid, snapshot_date date, str_xp integer, end_xp integer, dex_xp integer, int_xp integer, dis_xp integer, primary key (user_id, snapshot_date))`.
   - Updated atomically on every XP event for `event_date_local`.
2. **Cosmetics & Character Loadout (`cosmetics_catalog`, `user_cosmetics`, `character_loadout`):**
   - Seed starter outfits/backdrops/titles; backfill `"Wanderer"` default (`male`) while providing a one-time first-login sync from browser `localStorage` (`evolvr-avatar:${userId}`) into `character_loadout` if untouched.
3. **Safe Provenance Backfill (Zero Invented XP):**
   - Idempotent SQL function run once at `0015` apply time:
     - Iterates existing `xp_events` ordered chronologically per user (`event_key = 'legacy:' || xp_events.id`):
       - `'strength'` -> `100% strength` (`source_kind = 'legacy_seed'`)
       - `'endurance'` -> `100% endurance`
       - `'discipline'` where `source_type = 'study'` -> `80% intellect / 20% discipline` (using Hamilton remainder)
       - `'discipline'` where `source_type <> 'study'` -> `100% discipline`
       - `'physique'` & `'recovery'` -> **SKIPPED from `core_attributes`** (`physique` and `recovery` remain readable in `stats` & `xp_events` as the user's **Legacy Era Archive**).
     - Reconstructs `daily_attribute_snapshots` per historical `event_date_local` using cumulative window `SUM(xp_amount) OVER (PARTITION BY user_id, attribute_key ORDER BY event_date_local)` so the Character Build Radar 30-day overlay works accurately on Day 1 of launch!
   - Enforces reconciliation invariant check: for every user, `SUM(core_attribute_xp_events.xp_amount) = SUM(core_attributes.xp)`.

---

## 3. Edge Cases & Risk Mitigations

| Edge Case | Risk | Mitigation Rule |
|---|---|---|
| User changes system timezone rapidly / travels East-to-West | Earning double daily habit XP across overlapping local midnights | Accept valid IANA TZ, rate-limit `profiles.timezone` updates (e.g., max 1 change per 18h or clamp `event_date_local` vs UTC within valid `[-12h, +14h]` band) |
| Legacy user with high `physique`/`recovery` sees "dropped" radar axes | User confusion thinking XP was deleted | Character Sheet displays a dedicated **"Legacy Archive (v1)"** plaque showing exact preserved `Physique` & `Recovery` totals + link to legacy chronicle filter |
| Client triggers retry while offline/flaky mobile network | Duplicate workout or study session XP | Mandatory UUID `p_client_request_id` cached in `idempotency_keys`; identical key returns prior receipt JSON cleanly |
| User exceeds healthy daily XP cap (`650 XP/day`) | Legitimate marathon day or study binge breaks Action Streak | Activity row still persists (`xp_events` logs `capReached: true`, `xpGained: 0`), ladders (`exercise_ranks` / `subject_ranks`) and Action Streak still credit cleanly |
| `0015` migration rollback needed | Schema drift or mismatch | All `0012`–`0015` tables (`core_*`, `daily_attribute_snapshots`, `activity_sessions`, `idempotency_keys`, `cosmetics_*`) are strictly additive; legacy `stats` & `xp_events` remain untouched, allowing full rollback cleanly without data loss |

---

## 4. Phased Implementation Plan & Dependencies

| Phase | Target Deliverables | Dependencies | Required Automated Tests |
|---|---|---|---|
| **Phase 3A** (`0012`) | RLS lockdown, `SECURITY DEFINER` RPC hardening, `resolve_user_local_date`, `quest` retirement fix | `0011_daily_presence.sql` applied cleanly | RLS negative tests (`psql`/pgTAP: direct `UPDATE stats` & `INSERT xp_events` fail as `authenticated`); quest double-completion rejected; deactivated task rejected |
| **Phase 3B** (`0013`) | `core_attributes`, `core_attribute_xp_events`, `idempotency_keys`, dual-curve SQL math + SQL/TS parity | Phase 3A | Cross-language parity suite verifying `allocate_core_attribute_xp()` and `core_global/attribute_xp_for_level()` in SQL match `core-attributes.ts` across 1,000 random totals |
| **Phase 3C** (`0014`) | `activity_sessions` table, Cardio/Sport/Reading/Mobility UI forms, V2 RPCs, daily caps, study first-log LP fix | Phase 3B | Integration tests for `0` min rejection, max cap enforcement, duplicate `request_key` replay returning `xpGained` once, and `Sum(attr) == Global` invariant |
| **Phase 3D** (`0015`) | `daily_attribute_snapshots`, provenance backfill for `STR/END/DIS/Study->INT`, `cosmetics_catalog`, `character_loadout` | Phase 3C | Migration rehearsal against anonymized staging dump: reconcile `SUM(ledger) = SUM(aggregates)`, prove `physique`/`recovery` untouched, verify locked cosmetics rejected by equip RPC |
| **Phase 3E** (`UI & Store`) | Zustand full-slice hydration/sync, 5-axis Canonical Radar + Legacy Archive drawer, Outfit/Title equips, Journey Chronicle filter update | Phase 3D | Playwright E2E at `1440×900` & `390×844` testing live task/workout/cardio/study logging, idempotent rapid clicks, radar 30d comparison, and zero console/network errors |
