# EVOLVR — Migration `0013_core_attributes_ledger.sql` Final Safety Review

> **Status:** `PGLITE VERIFIED (LOCAL ONLY)` — **NOT APPLIED REMOTELY**  
> **Target Staging Project (when approved):** `<STAGING_PROJECT_REF>`  
> **Production Project (DO NOT TOUCH):** `<PRODUCTION_PROJECT_REF>`  
> **SQL File:** [`supabase/migrations/0013_core_attributes_ledger.sql`](../../supabase/migrations/0013_core_attributes_ledger.sql)  
> **Tests:** [`tests/evolvr-redesign/phase5c.test.mjs`](../../tests/evolvr-redesign/phase5c.test.mjs) (part of `43/43` local suite)
> **Updated Audit:** See [`docs/release/DATABASE_MIGRATION_READINESS.md`](../release/DATABASE_MIGRATION_READINESS.md) for the complete pre-PR readiness matrix and rollout gating.

---

## 1. Real Issues Found & Fixed During This Audit

1. **Negative compensating adjustment bug (FIXED):**  
   Initial draft filtered `where user_id = p_user_id and amount > 0`, which would have ignored negative compensating rows inserted by `0012` undo RPCs (`source_type = 'adjustment', amount < 0`).  
   - **Fix:** Updated to `where user_id = p_user_id and amount <> 0`, signed integer Hamilton split with `source_kind = 'reversal'` for negative amounts, and `greatest(0, sum(...))` aggregate reconciliation.
2. **Timezone helper name mismatch (FIXED):**  
   Initial draft called `public.resolve_user_local_date(...)`, whereas `0012_security_timezone_hardening.sql` actually defines `public.user_local_date(p_user_id uuid, p_ts timestamptz default now())`.  
   - **Fix:** Replaced with `public.user_local_date(p_user_id, v_event.created_at)` and verified end-to-end against `0001`–`0012` in PGlite.
3. **Cumulative snapshot backfill missing (FIXED):**  
   Added deterministic `daily_attribute_snapshots` reconstruction inside `backfill_core_attributes_from_legacy()` so 30-day radar overlays work accurately from Day 1.
4. **Integer division precision (FIXED):**  
   Replaced `floor(amount * 0.8)` with exact integer division `(v_abs_amount * 80) / 100` to eliminate floating-point drift on large values (hardened to `bigint` in pre-PR review).
5. **Study reversal provenance & unverifiable adjustment safety (FIXED in pre-PR review):**  
   `archive_recent_study_session()` (`0012`) writes `source_type = 'adjustment', source_id = p_session_id`. Backfill now checks for a matching positive `xp_events` row (`user_id`, `source_id`, `stat_type`) before reversing: verified study reversals reverse using exact `bigint` signed `80% INT / 20% DIS` Hamilton split; verified workout/task reversals reverse their exact original attribute; unverifiable adjustments (missing `source_id`, positive adjustment, or no matching positive source event) are skipped and counted in `skippedUnverifiedAdjustments`.
6. **Zero-value CHECK constraint & `service_role` execute grant (FIXED in pre-PR review):**  
   Added `check (xp_amount <> 0)` on `core_attribute_xp_events.xp_amount`, `bigint` arithmetic for Hamilton split and aggregate sums, and a portable `if exists (select 1 from pg_roles where rolname = 'service_role')` grant for `backfill_core_attributes_from_legacy(uuid)` while keeping `PUBLIC`, `anon`, and `authenticated` revoked.

---

## 2. Historical Provenance Matrix

| Legacy `xp_events.stat_type` | `source_type` | Canonical Mapping | Justification |
|---|---|---|---|
| `strength` | any | `100% STR` (`strength`) | Identical domain meaning |
| `endurance` | any | `100% END` (`endurance`) | Identical domain meaning |
| `discipline` | `study` | `80% INT / 20% DIS` (Hamilton) | Unambiguously provable via `source_type = 'study'` |
| `discipline` | `task`, `adjustment`, other | `100% DIS` (`discipline`) | Habits & commitments remain `DIS` |
| `physique` | any | **Skipped (Legacy Archive)** | Must NOT auto-map to `DEX` |
| `recovery` | any | **Skipped (Legacy Archive)** | Must NOT auto-map to `INT` |

- `public.stats` and `public.xp_events` remain **100% untouched** and readable.
- `get_legacy_build_summary()` returns preserved `physique` and `recovery` XP read-only for the authenticated user.

---

## 3. Security & Integrity Checklist

| Requirement | Status | Evidence |
|---|---|---|
| Additive only; zero legacy table mutations | **PASS** | Only creates `core_attributes`, `core_attribute_xp_events`, `daily_attribute_snapshots` |
| RLS enabled on all 3 new tables | **PASS** | `SELECT`-only policies (`auth.uid() = user_id`) |
| Direct client DML blocked | **PASS (PGlite)** | `update public.core_attributes ...` fails with `permission denied` |
| Cross-user isolation | **PASS (PGlite)** | User B sees `0` rows of User A across all 3 new tables |
| Pinned `search_path` on all functions | **PASS** | `set search_path = public, pg_temp` on all 4 functions |
| Least-privilege grants | **PASS (PGlite)** | `backfill_core_attributes_from_legacy` revoked from `public, anon, authenticated`; explicitly granted to `service_role` when present |
| Idempotent replay protection | **PASS (PGlite)** | `unique (user_id, event_key, attribute_key)`; 2nd run inserts `0` rows |
| Negative adjustment reversal | **PASS (PGlite)** | Verifiable workout (`+120` / `-40` = `80 STR`), full study (`+50` / `-50` = `0 INT, 0 DIS`), odd partial study (`+45` / `-22` / `-23` = `0 INT, 0 DIS`), and unverifiable adjustments skipped (`skippedUnverifiedAdjustments = 4`) |
| Zero XP handling | **PASS (PGlite)** | `amount = 0` skipped in backfill AND rejected by `CHECK (xp_amount <> 0)` |
| Odd integer Hamilton split parity (`1..50`) | **PASS (PGlite)** | Exact SQL ↔ TS match across all 50 values; `INT + DIS === amount` |
| Dual-curve SQL ↔ TS parity | **PASS (after pre-PR fix)** | Initially `src/lib/core-attributes.ts` still used the linear stub (`100 + 25d`), returning `325` at Lv 10 while SQL returned `537`. Fixed on `redesign/pixel-rpg-v2-final` and parity-tested at levels `1, 5, 10, 25, 50, 51`. |
| Failed transaction rollback | **PASS (PGlite)** | Explicit `begin; insert ...; rollback;` leaves `0` rows |
| Double-apply safety | **PASS (PGlite)** | Applying `0013` twice succeeds cleanly |
| `daily_attribute_snapshots` reconciliation | **PASS (PGlite)** | Latest row matches final `core_attributes` (`80/0/0/40/30`) |
| Depends on `0011` and `0012` | **PASS** | Requires `public.user_local_date` from `0012` |

---

## 4. Forward-Recovery & Rollback Strategy

Because `0013` is strictly additive and leaves `public.stats` and `public.xp_events` untouched:
1. If backfill logic requires adjustment, author a forward corrective migration that deletes only `source_kind in ('legacy_seed', 'reversal')` rows originating from `'legacy:%'`, re-runs `backfill_core_attributes_from_legacy(user_id)`, and reconciles aggregates + snapshots.
2. Never delete or mutate `public.xp_events` or `public.stats`.
3. `0013` does **not** yet cut over `complete_task` / `add_workout` / `add_study_session` to write directly into `core_attribute_xp_events` (that belongs in the planned `0014` V2 RPC migration after staging sign-off on `0013`).

## 5. Approval Gate

**Do NOT apply `0013_core_attributes_ledger.sql` remotely until explicit approval is granted for the dedicated staging project (`<STAGING_PROJECT_REF>`) and the pre-apply items in `DATABASE_MIGRATION_READINESS.md` are reviewed.**

