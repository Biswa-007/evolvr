# Evolvr — Canonical Five-Attribute Progression Status

**Audit Date:** 2026-12-28  
**Branch:** `redesign/pixel-rpg-v2-final`  
**Overall Backend Status:** **PROJECTION ONLY (NOT YET PERSISTENT END-TO-END)**

---

## 1. End-to-End Flow Trace

```text
Activity Completion (UI)
  │
  ▼
Secure RPC (0012): complete_task / add_workout / add_study_session
  │  ├─ Writes legacy public.stats (strength, discipline, endurance, physique, recovery)
  │  ├─ Writes legacy public.xp_events (positive events; archive_* writes negative 'adjustment')
  │  └─ Computes character level via public.character_level_for_user()  ← LEGACY floor(avg(stats))
  │     ❌ Does NOT write to public.core_attribute_xp_events
  │     ❌ Does NOT update public.core_attributes
  │     ❌ Does NOT update public.daily_attribute_snapshots
  │
  ▼
Zustand Store (src/lib/store.ts)
  │  ├─ Hydrates legacy stats via fetchStats()
  │  ├─ Recomputes global level/rank via characterLevelFromStats()      ← LEGACY xp-engine.ts
  │  └─ ❌ Does NOT query core_attributes, daily_attribute_snapshots, or get_legacy_build_summary()
  │
  ▼
Character Stat Sigil & Attribute Details (/profile, /analytics)
     ├─ Calls fetchEnrichedXpEvents() → queries legacy public.xp_events (.limit(500))
     └─ Runs client-side projectLegacyEventsToCoreAttributes()
        ├─ Splits study XP 80% INT / 20% DIS (Hamilton integer split)
        ├─ Preserves physique & recovery in Legacy Archive
        └─ ⚠️ Drops negative reversal events (amount <= 0) & silently truncates beyond 500 events
```

---

## 2. Explicit Answers to Audit Questions

| # | Question | Verified Answer | Status |
|---:|---|---|---|
| 1 | **Which screens currently project attributes from legacy `xp_events`?** | **`src/app/(app)/profile/page.tsx`** (line 109) and **`src/app/(app)/analytics/page.tsx`** (line 149). Both pass `fetchEnrichedXpEvents()` into `projectLegacyEventsToCoreAttributes(...)` and render `CharacterStatSigil`. No screen queries `core_attributes` or `core_attribute_xp_events` yet. | **PROJECTION** |
| 2 | **Does migration `0013` automatically run its historical backfill?** | **No.** `0013_core_attributes_ledger.sql` only *defines* `public.backfill_core_attributes_from_legacy(p_user_id uuid)`. It never invokes it for existing users. | **NOT AUTOMATED** |
| 3 | **Does the backfill have a safe privileged execution path?** | **Partially.** It uses `SECURITY DEFINER`, `set search_path = public, pg_temp`, and revokes execute from `public, anon, authenticated` (verified blocked in PGlite). However, it does **not** explicitly grant execute to `service_role`, so in Supabase it is only directly callable by the function owner (`postgres`) until an explicit grant/owner runbook is confirmed. It also calls `public.user_local_date(p_user_id, ...)`, which succeeds when `auth.uid()` is `NULL` (privileged SQL session) but would raise `Forbidden` if an impersonated JWT `auth.uid()` were set for another user. | **NEEDS GRANT REVIEW** |
| 4 | **Do existing activity RPCs write to the canonical ledger?** | **No.** `complete_task`, `add_workout`, `add_study_session`, `archive_recent_workout`, and `archive_recent_study_session` (from `0012`) only write to legacy `public.stats` and `public.xp_events`. | **NOT WIRED** |
| 5 | **Do global level and rank still use legacy statistics?** | **Yes.** Backend `public.character_level_for_user()` (`0012`, lines 295–317) and frontend `src/lib/store.ts` (`characterLevelFromStats` from `src/lib/xp-engine.ts`) both compute global level as `floor(avg(level_from_xp(xp)))` over the 5 legacy stats (`100 * n^1.5`). The new quadratic global curve in `src/lib/core-attributes.ts` and `0013` is **not** switched on for visible global level/rank. | **LEGACY ACTIVE** |
| 6 | **Is a subsequent migration (`0014`) required for fully persistent five-attribute progression?** | **Yes.** Migration `0013` is strictly additive schema + backfill helper. A dedicated future migration (`0014`) is required to make five-attribute progression genuinely persistent and server-authoritative. | **REQUIRED** |

---

## 3. Additional Client-Side Projection Limitations Identified

1. **`.limit(500)` truncation (`src/lib/supabase/queries.ts:392`):** `fetchEnrichedXpEvents()` fetches only the latest 500 `xp_events`. Users exceeding 500 events will silently lose older XP from the projected Stat Sigil totals until the UI switches to server-aggregated `core_attributes` + `daily_attribute_snapshots`.
2. **Negative adjustments ignored (`src/lib/core-attributes.ts:321`):** `projectLegacyEventsToCoreAttributes()` clamps `Math.max(0, Math.floor(Number(event.amount) || 0))` and skips `amount <= 0`. Archived workouts/study sessions (negative `adjustment` events) are therefore not subtracted in the client-side projection.

---

## 4. Required Scope for Future Migration `0014` (Design Only — Do Not Rush)

1. Dual-write (or cut over) inside `complete_task`, `add_workout`, `add_study_session`, `archive_recent_workout`, and `archive_recent_study_session` so every mutation atomically inserts into `core_attribute_xp_events` (using deterministic `event_key` matching `progression_idempotency`), updates `core_attributes`, and updates `daily_attribute_snapshots`.
2. Preserve exact reversal provenance on `archive_recent_study_session()` (split `-80% INT / -20% DIS` mirroring the original study event, not `-100% DIS`).
3. Add explicit `core_attribute_key` support on `public.tasks` (preserving legacy `stat_type` during transition) and activity types for cardio/sport (`END`/`DEX`).
4. Add SQL helper `public.core_global_level_from_xp()` (or view/RPC) using `core_global_xp_for_level()` (`round(100 + 35d + 1.5d²)`) and switch visible global level/rank **only after** `core_attributes` is populated and reconciled for all users.
5. Update frontend `queries.ts`, `store.ts`, `/profile`, and `/analytics` to read `core_attributes`, `daily_attribute_snapshots`, `core_attribute_xp_events` (paginated), and `get_legacy_build_summary()` directly.
6. Re-verify `0012` → `0013` → `0014` in PGlite and dedicated staging before any production rollout.
