# Evolvr — Database Migration Readiness (`0013_core_attributes_ledger.sql`)

**Audit Date:** 2026-12-28  
**SQL Reviewed:** `supabase/migrations/0013_core_attributes_ledger.sql`  
**Remote Application Status:** **NOT APPLIED REMOTELY (PGlite verified locally only)**  
**Overall Readiness Verdict:** **BLOCKED FOR REMOTE APPLY** pending resolution of the pre-apply items below and explicit staging approval.

---

## 1. Independent SQL Review Checklist

| Requirement | Status | Detailed Finding & Evidence |
|---|---|---|
| **Positive XP events** | **PASS (PGlite)** | `strength`, `endurance`, `discipline` (non-study) map 100%; `discipline` + `source_type = 'study'` splits 80% INT / 20% DIS. |
| **Negative compensating reversals** | **FAIL / BUG** | Workout reversal (`stat_type='strength', source_type='adjustment', amount=-40`) works and writes `source_kind='reversal'`. **HOWEVER**, `archive_recent_study_session()` (`0012`, line 1517) writes `stat_type='discipline', source_type='adjustment', source_id=p_session_id`. Because `0013` line 221 checks `v_event.source_type = 'study'`, a study-session reversal falls through to `discipline` only (`0% INT / -100% DIS`), inflating `INT` and under-crediting/clamping `DIS`. |
| **Zero-value handling** | **PASS (with note)** | Backfill skips `amount = 0` (`where ... and amount <> 0`). Minor hardening gap: `core_attribute_xp_events.xp_amount` lacks a table-level `CHECK (xp_amount <> 0)` constraint. |
| **Exact integer splitting** | **PASS (with note)** | `(v_abs_amount * 80) / 100` and `(v_abs_amount * 20) / 100` with largest-remainder tie break eliminates floating-point drift; matches TS `allocateCoreAttributeXp()`. Note: uses 32-bit `integer`, which would overflow only above `26,843,545` XP (`bigint` recommended for defense-in-depth). |
| **Idempotent backfill** | **PASS (PGlite)** | `unique (user_id, event_key, attribute_key)` with `on conflict do nothing`; 2nd backfill run inserts `0` rows. Re-applying `0013` DDL twice succeeds cleanly. |
| **Snapshot reconstruction** | **PASS (PGlite)** | Rebuilds `daily_attribute_snapshots` cleanly from ledger dates using cumulative window `sum(...) over (order by d)`. Display clamps `greatest(0, ...)` per row while preserving the unclamped running sum across dates (matching `core_attributes` reconciliation). |
| **Transaction rollback** | **PASS (PGlite)** | Explicit `begin; insert ...; rollback;` leaves `0` persisted rows. |
| **Legacy Archive preservation** | **PASS (PGlite)** | `public.stats` and `public.xp_events` are untouched; `physique` and `recovery` are intentionally skipped from canonical mapping and returned read-only via `get_legacy_build_summary()`. |
| **RLS and grants** | **PASS (PGlite)** | RLS enabled on all 3 new tables; `SELECT`-only policies (`auth.uid() = user_id`); direct client DML revoked (`update` rejected with `permission denied`); cross-user reads return `0` rows; `anon` rejected on all 3 tables and both RPCs. |
| **Function ownership & `search_path`** | **PASS** | All 4 functions pin `set search_path = public, pg_temp`. Both `SECURITY DEFINER` functions (`get_legacy_build_summary`, `backfill_core_attributes_from_legacy`) avoid untrusted path resolution. |
| **Privileged backfill execute path** | **BLOCKED (Review)** | Line 305 runs `revoke all on function public.backfill_core_attributes_from_legacy(uuid) from public, anon, authenticated;`, with **no explicit `grant execute ... to service_role`**. In Supabase, `service_role` will not inherit revoked `PUBLIC` execute privileges unless explicitly granted; only the function owner (`postgres`) can call it directly. |
| **Append-only immutability enforcement** | **WARN** | Clients cannot `UPDATE`/`DELETE` `core_attribute_xp_events` (revoked grants + no policies). However, there is no `BEFORE UPDATE OR DELETE` trigger protecting the ledger from accidental mutation by privileged roles. |
| **Rollback comment accuracy** | **WARN** | Lines 309–311 state recovery clears only `source_kind = 'legacy_seed'` rows, omitting `source_kind = 'reversal'` rows originating from `'legacy:%'`. |
| **Dual-curve SQL ↔ TS parity** | **PASS (PGlite)** | After updating `src/lib/core-attributes.ts`, `core_attribute_xp_for_level()` and `core_global_xp_for_level()` match TypeScript exactly for levels `1, 5, 10, 25, 50, 51`. |
| **Public privacy of SQL file** | **PASS** | Hardcoded staging project ref in line 11 comment replaced with `<STAGING_PROJECT_REF>`. |

---

## 2. Recommended Remediation Before Applying `0013` to Staging

1. **Fix study-session reversal attribution in `backfill_core_attributes_from_legacy()`:**  
   When `v_event.stat_type = 'discipline' and v_event.source_type = 'adjustment' and v_event.amount < 0 and v_event.source_id is not null`, check whether a matching positive study event exists (`exists (select 1 from public.xp_events o where o.user_id = p_user_id and o.source_type = 'study' and o.source_id = v_event.source_id)` or a row in `public.study_sessions`). If so, apply the signed `80% INT / 20% DIS` Hamilton split instead of `-100% DIS`. Add a PGlite test for logging + archiving a study session and backfilling.
2. **Add `check (xp_amount <> 0)`** on `public.core_attribute_xp_events.xp_amount`.
3. **Decide and document privileged execution path** for `backfill_core_attributes_from_legacy(uuid)`: either run strictly as DB owner `postgres` in migration runbooks or add explicit `grant execute ... to service_role;` if invoked via Edge Functions / server jobs.
4. **Update lines 309–311 rollback comment** to specify deleting `source_kind in ('legacy_seed', 'reversal') and event_key like 'legacy:%'` (matching `MIGRATION_0013_FINAL_REVIEW.md`).
5. **Optional hardening:** Cast `v_abs_amount::bigint` in `(v_abs_amount * 80) / 100`, and verify live staging execution of `0001`–`0012` → `0013` before planning `0014`.

---

## 3. Dependency & Rollout Ordering

1. **Production database (`<PRODUCTION_PROJECT_REF>`):** **DO NOT TOUCH** until staging verification of `0013` (and `0014` if shipping persistent 5-attribute progression together) is approved.
2. **Staging database (`<STAGING_PROJECT_REF>`):** Currently at migrations `0001`–`0012` (per Phase 4B report). Do **not** push `0013` until items 1–4 above are resolved and explicitly approved.
3. **Historical `xp_events` and `stats`:** Remain strictly intact and untouched across `0012`, `0013`, and planned `0014`.
