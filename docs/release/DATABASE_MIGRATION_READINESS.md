# Evolvr — Database Migration Readiness (`0013_core_attributes_ledger.sql`)

**Audit Date:** 2026-12-28  
**SQL File:** `supabase/migrations/0013_core_attributes_ledger.sql`  
**Remote Application Status:** **NOT APPLIED REMOTELY (PGlite verified locally only)**  
**Overall Local Readiness Verdict:** **PASS (PGlite) / BLOCKED FOR REMOTE APPLY** pending explicit staging approval (and note `0014` is still required for live RPC integration).

---

## 1. SQL Fixes Applied on `redesign/pixel-rpg-v2-final`

1. **Verifiable reversal provenance (`backfill_core_attributes_from_legacy`):**
   - Study-session reversals (`source_type = 'adjustment'`, `amount < 0`, `stat_type = 'discipline'`, non-null `source_id`) are checked against `public.xp_events` for a matching positive row (`user_id`, `stat_type = 'discipline'`, `source_type = 'study'`, `source_id`, `amount > 0`). When verified, they reverse using the exact signed `bigint` Hamilton split (`80% INT / 20% DIS`).
   - Discipline task reversals match positive `source_type = 'task'` rows (`-100% DIS`).
   - Strength/Endurance reversals match positive `source_type in ('workout', 'task')` rows (`-100%` original attribute).
   - **Unclassifiable adjustments** (positive `source_type = 'adjustment'`, `source_id IS NULL`, or no matching positive source row) are **skipped rather than guessed** and reported in the returned JSON receipt as `skippedUnverifiedAdjustments`.
   - Both original (`source_kind = 'legacy_seed'`) and reversal (`source_kind = 'reversal'`) rows use distinct `event_key = 'legacy:' || v_event.id::text`, keeping every event independently auditable.
2. **Least-privilege execution grant (`backfill_core_attributes_from_legacy`):**
   - Remains revoked from `PUBLIC`, `anon`, and `authenticated`.
   - Explicitly grants `EXECUTE` to Supabase's `service_role` inside a portable `if exists (select 1 from pg_roles where rolname = 'service_role')` block (works cleanly on both Supabase and minimal Postgres/PGlite).
3. **Zero-value ledger constraint:**
   - Added `check (xp_amount <> 0)` on `public.core_attribute_xp_events.xp_amount`.
   - Backfill skips `amount = 0` and only inserts non-zero slices (`if v_int_xp > 0`, `if v_dis_xp > 0`).
4. **Integer overflow hardening:**
   - Cast `v_abs_amount` and split/sum calculations to `bigint` before safely casting final non-overflowing slices/aggregates to `integer`.
5. **Forward-recovery & rollback documentation:**
   - Updated the SQL recovery block to explicitly clear only `source_kind in ('legacy_seed', 'reversal') and event_key like 'legacy:%'`, re-run `backfill_core_attributes_from_legacy(user_id)`, reconcile `core_attributes` (`greatest(0, sum)`), rebuild `daily_attribute_snapshots`, and preserve duplicate prevention (`unique (user_id, event_key, attribute_key)`). Never deletes or rewrites historical `public.xp_events` or `public.stats`.

---

## 2. Independent PGlite Verification Matrix (`tests/evolvr-redesign/phase5c.test.mjs`)

| Test Case | Status | Verified Outcome |
|---|---|---|
| Positive study XP (`+50`, odd `+45`) | **PASS (PGlite)** | `+50` → `+40 INT / +10 DIS`; `+45` → `+36 INT / +9 DIS` |
| Negative study reversal (full `-50`) | **PASS (PGlite)** | Matching `source_id` reverses exact `-40 INT / -10 DIS` (`source_kind = 'reversal'`); net `0 / 0`; both original & reversal rows remain auditable |
| Odd partial study reversals (`-22`, `-23` vs `+45`) | **PASS (PGlite)** | `-22` → `-18 INT / -4 DIS`; `-23` → `-18 INT / -5 DIS`; net strictly `0 INT / 0 DIS` |
| Verifiable strength XP & reversal (`+120`, `-40`) | **PASS (PGlite)** | Exact `80 STR` net |
| Verifiable discipline task & partial reversal (`+30`, `-10`) | **PASS (PGlite)** | Exact `20 DIS` net (plus unrevoked study `10 DIS` = `30 DIS` total) |
| Unclassifiable adjustments (`NULL` / orphan / positive) | **PASS (PGlite)** | All `4` skipped (`skippedUnverifiedAdjustments = 4`), zero guessed rows |
| Zero XP handling | **PASS (PGlite)** | Skipped by backfill AND direct `xp_amount = 0` insert rejected by `CHECK (xp_amount <> 0)` |
| Repeated backfill (idempotency) | **PASS (PGlite)** | 2nd run returns `insertedEvents = 0` |
| Double-apply DDL safety | **PASS (PGlite)** | Applying `0013` twice succeeds cleanly |
| Snapshot reconciliation | **PASS (PGlite)** | Latest `daily_attribute_snapshots` row matches `core_attributes` (`80 / 0 / 0 / 40 / 30`) |
| Partial transaction failure rollback | **PASS (PGlite)** | `begin; insert ...; rollback;` leaves `0` persisted rows |
| Execute privilege verification | **PASS (PGlite)** | `PUBLIC = false`, `anon = false`, `authenticated = false`, `service_role = true` |
| Two-user isolation & client DML block | **PASS (PGlite)** | User B sees `0` rows of User A across all 3 canonical tables; direct `UPDATE` fails with `permission denied` |
| Legacy Archive preservation | **PASS (PGlite)** | `physique = 80`, `recovery = 25` untouched and returned read-only by `get_legacy_build_summary()` |
| Dual-curve SQL ↔ TS parity (`1, 5, 10, 25, 50, 51`) | **PASS (PGlite)** | Both `core_attribute_xp_for_level` and `core_global_xp_for_level` match TypeScript exactly |
| Remote staging / production apply | **NOT TESTED** | Explicitly prohibited in this audit phase |

---

## 3. Rollout Notes & Remaining Advisory Items

1. **No remote migrations were applied.** Staging (`<STAGING_PROJECT_REF>`) remains at `0001`–`0012` (per Phase 4B/4C reports). Production (`<PRODUCTION_PROJECT_REF>`) remains untouched.
2. **Non-blocking note:** `core_attribute_xp_events` relies on RLS/revoked grants to remain immutable for clients; adding a `BEFORE UPDATE OR DELETE` trigger to guard privileged roles can be considered during `0014` if desired.
3. **Future `0014` requirement:** `0013` is additive only and does **not** wire `complete_task`, `add_workout`, `add_study_session`, or `archive_recent_*` to write into the canonical ledger.
