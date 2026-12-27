# Evolvr — Canonical Five-Attribute Progression Status

**Audit Date:** 2026-12-28  
**Branch:** `redesign/pixel-rpg-v2-final`  
**Overall Backend Status:** **PROJECTION ONLY (NOT YET PERSISTENT END-TO-END)**

---

## 1. End-to-End Activity-to-Progression Flow

```text
Activity Completion (UI)
  │
  ▼
Secure RPC (0012): complete_task / add_workout / add_study_session / archive_recent_*
  │  ├─ LEGACY WRITE: public.stats (strength, discipline, endurance, physique, recovery)
  │  ├─ LEGACY WRITE: public.xp_events (positive events; archive_* inserts negative 'adjustment')
  │  ├─ LEGACY GLOBAL LEVEL: public.character_level_for_user()  ← floor(avg(legacy stats))
  │  └─ ❌ NO canonical write to core_attribute_xp_events / core_attributes / daily_attribute_snapshots
  │
  ▼
Migration 0013 (LOCAL PGLITE ONLY — NOT APPLIED REMOTELY)
  │  ├─ Defines additive tables: core_attributes, core_attribute_xp_events, daily_attribute_snapshots
  │  ├─ Defines get_legacy_build_summary() (read-only physique & recovery archive)
  │  ├─ Defines backfill_core_attributes_from_legacy(uuid) (service_role / owner only; NOT auto-run)
  │  └─ Hardened in pre-PR review: verifiable study/task/workout reversals, CHECK (xp_amount <> 0), bigint math
  │
  ▼
Zustand Store (src/lib/store.ts)
  │  ├─ Reads legacy public.stats via fetchStats()
  │  ├─ Recomputes visible global level/rank via characterLevelFromStats() (src/lib/xp-engine.ts)
  │  └─ ❌ Does NOT query core_attributes, daily_attribute_snapshots, or get_legacy_build_summary()
  │
  ▼
Character Stat Sigil & Attribute Details (/profile, /analytics)
     ├─ Reads legacy public.xp_events via fetchEnrichedXpEvents() (.limit(500))
     └─ Runs client-side projectLegacyEventsToCoreAttributes()
        ├─ Splits study XP 80% INT / 20% DIS (Hamilton integer split)
        ├─ Preserves physique & recovery in Legacy Archive
        └─ ⚠️ Ignores negative reversal events (amount <= 0) & silently truncates beyond 500 events
```

---

## 2. Classification by Layer

| Layer | Current Mechanism | Persisted? | Status |
|---|---|---|---|
| **Legacy XP writes** | `complete_task`, `add_workout`, `add_study_session`, `archive_recent_*` → `public.stats` & `public.xp_events` | **Yes (0001–0012)** | **ACTIVE** |
| **Canonical attribute writes** | None wired into activity RPCs yet; `0013` only provides tables + `backfill_core_attributes_from_legacy()` | **No** | **NOT WIRED (Needs `0014`)** |
| **Canonical attribute aggregates** | `public.core_attributes` & `public.daily_attribute_snapshots` populated only when backfill runs | **No (remote)** | **UNAPPLIED (`0013` local only)** |
| **Client-side projected values** | `profile/page.tsx:109` and `analytics/page.tsx:149` via `projectLegacyEventsToCoreAttributes()` | **No (projection)** | **ACTIVE (`.limit(500)`, drops reversals)** |
| **Global level & rank** | `public.character_level_for_user()` (`0012`) & `characterLevelFromStats()` (`xp-engine.ts`) over legacy `100 * n^1.5` average | **Yes (legacy)** | **LEGACY ACTIVE** |
| **New quadratic global curve math** | `coreGlobalXpForNextLevel()` (`core-attributes.ts`) ↔ `core_global_xp_for_level()` (`0013`): `round(100 + 35d + 1.5d²)` | **Math only** | **PASS (Parity Lv 1, 5, 10, 25, 50, 51)** |

---

## 3. Explicit Answers to Audit Questions

1. **Which screens project from legacy `xp_events`?**  
   `src/app/(app)/profile/page.tsx` and `src/app/(app)/analytics/page.tsx` (both via `fetchEnrichedXpEvents()` + `projectLegacyEventsToCoreAttributes()`).
2. **Does `0013` automatically run the historical backfill?**  
   **No.** It only defines `public.backfill_core_attributes_from_legacy(uuid)`.
3. **Does the backfill have a safe privileged execution path?**  
   **Yes (PGlite verified).** `SECURITY DEFINER`, `set search_path = public, pg_temp`, revoked from `PUBLIC`, `anon`, and `authenticated`, and explicitly granted to `service_role` (guarded by `pg_roles` check). Calling `user_local_date(p_user_id, ...)` succeeds when `auth.uid()` is `NULL` (standard owner/`service_role` SQL execution).
4. **Do existing activity RPCs write to the canonical ledger?**  
   **No.**
5. **Do global level and rank still use legacy statistics?**  
   **Yes.** Intentionally left unchanged until canonical backend cutover (`0014`).
6. **Is migration `0014` required?**  
   **Yes.** Migration `0013` does not complete the five-attribute backend.

---

## 4. Planned Future Scope for Migration `0014` (Not Implemented Here)

1. Atomically dual-write/cut over `complete_task`, `add_workout`, `add_study_session`, `archive_recent_workout`, and `archive_recent_study_session` into `core_attribute_xp_events`, `core_attributes`, and `daily_attribute_snapshots` using deterministic `event_key` values.
2. Mirror exact `-80% INT / -20% DIS` signed splits inside `archive_recent_study_session()`.
3. Add `core_attribute_key` on `public.tasks` and dedicated cardio/sport RPCs (`END`/`DEX`).
4. Add SQL `core_global_level_from_xp()` and switch visible global level/rank **only after** canonical totals are backfilled and reconciled for every user.
5. Update `queries.ts`, `store.ts`, `/profile`, and `/analytics` to read canonical tables directly (removing the `.limit(500)` client-side projection).
