# Evolvr RPG v2 — Pre-PR Final Audit Report

**Audit Date:** 2026-12-28  
**Active Workspace:** Windows staging workspace (`evolvr-staging`; original production workspace untouched)  
**Review Branch:** `redesign/pixel-rpg-v2-final` (local only — NOT pushed, NO PR created, NO merge into `main`)  
**Published Base Branch:** `origin/redesign/pixel-rpg-v2` at `cb98ab2` (left completely unchanged)  
**Remote Default Branch:** `origin/main` at `03f54d0` (left completely unchanged)

---

## Executive Requirement Matrix

| # | Audit Area | Status | Summary |
|---:|---|---|---|
| 1 | Git workspace, branch isolation & ancestry | **PASS** | Uncommitted staging working tree preserved via `git stash`; `redesign/pixel-rpg-v2-final` branched from `origin/redesign/pixel-rpg-v2` (`cb98ab2`). |
| 2 | Reconcile `origin/main` README commit | **PASS** | Isolated `README.md` update (`03f54d0`) merged cleanly (`4499911`, zero conflicts). |
| 3A | Global progression formula alignment | **PASS** | Fixed `src/lib/core-attributes.ts` from linear stub to `round(100 + 35d + 1.5d²)`; verified SQL ↔ TS parity at levels `1, 5, 10, 25, 50, 51`. |
| 3B | Five-attribute persistence end-to-end | **BLOCKED** | UI currently uses a client-side projection from legacy `xp_events` (`.limit(500)`). Activity RPCs and global level/rank do **not** yet write/read the canonical ledger; migration `0014` is required for full persistence. |
| 3C | Migration `0013` integrity review | **BLOCKED** | Additive schema, RLS, idempotency, rollback, and dual-curve SQL pass PGlite; however, pre-apply review found a **study-reversal provenance bug** (`source_type='adjustment'`), missing explicit `service_role` execute grant, missing `xp_amount <> 0` check, and rollback comment gap. |
| 3D | Security documentation reconciliation | **PASS** | Historical Phase 4 (`39/39`) and Phase 4B snapshots labeled as superseded; Phase 4C `53/53` vs `36/36` live script discrepancy explicitly reconciled. |
| 3E | Public repository privacy review | **PASS (HEAD) / BLOCKED (History)** | Removed project refs, URLs, hostnames, and local absolute paths from current tracked docs and `0013` comment. Earlier published commits on `origin/redesign/pixel-rpg-v2` still retain historical refs (no history rewrite performed without explicit approval). |
| 3F | Dependency reproducibility (Windows) | **PASS** | Clean `npm ci --include=optional` succeeded on Windows (`474` packages added, exit `0`, all native `win32-x64-msvc` optional deps present). |
| 3F | Dependency reproducibility (Linux/WSL) | **NOT TESTED** | WSL only has `docker-desktop` registered; no Linux WSL distro is installed in this environment. |
| 4 | Tests, typecheck, lint & production build | **PASS** | `npm test` (`43/43`), `tsc --noEmit --incremental false` (`0`), `eslint` (`0`), `next build` (`13/13` routes). |
| 5 | Live browser & WebGL visual QA | **NOT TESTED** | Phase 5C browser screenshots, animation frames, and GPU FPS remain unverified (no Playwright/Chromium runtime). |

---

## 1. Exact Git Ancestry

```text
*   4499911 (HEAD -> redesign/pixel-rpg-v2-final) Merge origin/main (README update) into redesign/pixel-rpg-v2-final
|\
| * 03f54d0 (origin/main, origin/HEAD) Revise README for improved project overview
* | cb98ab2 (origin/redesign/pixel-rpg-v2, redesign/pixel-rpg-v2, redesign/pixel-rpg-v1) feat(phase6): integrate Phase 5 RPG world, 4 archetypes, and 5-attribute Stat Sigil
* | 64790eb Phase 4B: Migration preflight checks and staging verification gate docs
* | cd63304 Phase 4: Security hardening, RPC idempotency, and timezone integrity
* | 2eed2f5 docs(architecture): Phase 3 core RPG progression architecture
* | 228e3cd style(rpg-ui): Phase 2 visual QA & dark-fantasy design refinement
* | 0a44783 feat(redesign): Evolvr Pixel RPG v1 checkpoint with dual auth
|/
* 88b13c9 (main, run_project) Remove Supabase temp files
* 0ccb903 Initial commit
```

Full commit hashes verified:
- `origin/main`: `03f54d0588fcd502388cadfdee1f489aea94b420`
- Feature branch common base: `88b13c9440c7e24b1728428a61529c9daebefd4e`
- `origin/redesign/pixel-rpg-v2`: `cb98ab24c6babb5cdf1103338004519fb3163ab5`
- Local-only `staging/phase4b-verification`: `a2612ec93f8646029ea002083f7777e39de159ef` (contains `10397e0` and `a2612ec`, plus unpushed raw test artifacts `staging-live.mjs` and `staging_live_results.json`)
- Merge commit on `redesign/pixel-rpg-v2-final`: `44999118e3dd8ac6ed6d2b8a031bc05a2512a664`

### Preserved Pre-Existing Staging Working Tree
When this audit began, `evolvr-staging` was checked out on `staging/phase4b-verification` (`a2612ec`) with uncommitted modifications/untracked Phase 5 files copied in (matching `cb98ab2` aside from CRLF line endings and an older `package-lock.json` containing `lightningcss-linux-x64-gnu` as a direct dependency). All uncommitted changes were preserved intact with `git stash push -u` before switching to `redesign/pixel-rpg-v2-final` based on `origin/redesign/pixel-rpg-v2`.

---

## 2. Differences Between Published v2 (`cb98ab2`) and Final Review Branch

1. **Merge commit `4499911`:** Integrates `origin/main` (`03f54d0`), which modified only `README.md`. *(Follow-up note: the merged `README.md` contains older copy mentioning "Next.js 15", "10 SQL migration files (0001 → 0010)", and magic-link-only auth; update it in a separate docs polish pass after review.)*
2. **Global progression formula fix (`src/lib/core-attributes.ts`):** Aligned `coreGlobalXpForNextLevel()` from `100 + 25 * (level - 1)` to `Math.round(100 + 35 * d + 1.5 * d * d)` (`d = level - 1`). Separate attribute-level curve (`coreAttributeXpForNextLevel`) and live visible global level (`xp-engine.ts` / `character_level_for_user`) were **not** changed.
3. **Parity & security tests (`tests/evolvr-redesign/core-attributes.test.mjs`, `tests/evolvr-redesign/phase5c.test.mjs`):**
   - Updated quadratic boundary assertions and cumulative level checks (`Lv 1, 2, 3, 5, 10, 25, 50, 51`).
   - Replaced hardcoded `537` check in `phase5c.test.mjs` with live SQL ↔ TS parity assertions for **both** curves across levels `1, 5, 10, 25, 50, 51`.
   - Added explicit PGlite assertions confirming `authenticated` cannot call `backfill_core_attributes_from_legacy()` and `anon` cannot access canonical tables or RPCs.
4. **Documentation & privacy updates:**
   - `supabase/MIGRATION_NOTES.md`: updated stale linear formula comment to the dual quadratic curves.
   - `supabase/migrations/0013_core_attributes_ledger.sql`: redacted staging project ref in line 11 comment only (SQL logic unchanged).
   - `docs/architecture/LEVEL_AND_RANK_DESIGN.md`: noted pre-PR alignment of `core-attributes.ts`.
   - `docs/architecture/MIGRATION_0013_FINAL_REVIEW.md`: corrected inaccurate prior parity note and redacted project refs.
   - `docs/character/CHARACTER_VISUAL_QA.md`: redacted staging hostname.
   - `docs/security/SECURITY_TEST_RESULTS.md`, `STAGING_TEST_MATRIX.md`, `STAGING_VERIFICATION_REPORT.md`, `PHASE4C_APPLICATION_REGRESSION_MATRIX.md`, `PHASE4C_AUTHENTICATED_SECURITY_REPORT.md`: added historical/superseded banners, reconciled test counts, and redacted private refs/URLs/hostnames/local paths.
5. **New release audit documents:**
   - `docs/release/PRE_PR_FINAL_AUDIT.md` (this file)
   - `docs/release/CANONICAL_PROGRESSION_STATUS.md`
   - `docs/release/DATABASE_MIGRATION_READINESS.md`

---

## 3. Formula Corrections Summary

| Level | `d = L - 1` | Old TS Linear Stub | SQL `0013` & Design Doc | Updated TS `coreGlobalXpForNextLevel` | Cumulative XP (`LEVEL_AND_RANK_DESIGN.md`) | Parity Status |
|---:|---:|---:|---:|---:|---:|---|
| 1 | 0 | 100 | 100 | **100** | 0 | **PASS** |
| 5 | 4 | 200 | 264 | **264** | 632 | **PASS** |
| 10 | 9 | 325 | 537 | **537** | 2,468 | **PASS** |
| 25 | 24 | 700 | 1,804 | **1,804** | 18,552 | **PASS** |
| 50 | 49 | 1,325 | 5,417 | **5,417** | 103,108 | **PASS** |
| 51 | 50 | 1,350 | 5,600 | **5,600** | 108,525 | **PASS** |

*Attribute curve (`round(60 + 20d + 0.8d²)`) remained unchanged and matches SQL ↔ TS at all tested levels (`1, 5, 10, 25, 50, 51`).*

---

## 4. Canonical Ledger Status & Migration 0013 Readiness

- **Canonical ledger status:** See [`CANONICAL_PROGRESSION_STATUS.md`](./CANONICAL_PROGRESSION_STATUS.md). Both `/profile` and `/analytics` currently compute the five attributes client-side from legacy `xp_events` (`.limit(500)`). Existing activity RPCs do **not** write to `core_attribute_xp_events` yet, and global level/rank still read legacy `public.stats`.
- **Migration `0013` readiness:** See [`DATABASE_MIGRATION_READINESS.md`](./DATABASE_MIGRATION_READINESS.md). **Not applied remotely.** Recommended fixes before staging apply include resolving the study-session reversal provenance lookup, adding an explicit `service_role` execute grant (if calling via service role), adding `check (xp_amount <> 0)`, and aligning the rollback comment.

---

## 5. Security Documentation Reconciliation

| Source Report | Scope / Environment | Recorded Result | Current Classification |
|---|---|---|---|
| `docs/security/SECURITY_TEST_RESULTS.md` | Local Node + PGlite (Phase 4, pre-staging) | `39/39` passing; live Supabase not run | **Historical snapshot (superseded)** |
| `docs/security/STAGING_TEST_MATRIX.md` | Live staging schema apply `0001`–`0012` (Phase 4B) | Schema/grants verified; live auth checks `NOT TESTED` | **Historical snapshot (superseded for live auth)** |
| `docs/security/PHASE4C_AUTHENTICATED_SECURITY_REPORT.md` | Live staging ordinary-JWT runner (`staging-live.mjs`, **not committed in public branch**) | **`36 Passed / 0 Failed`** | **Historical live staging evidence (redacted)** |
| `docs/security/PHASE4C_APPLICATION_REGRESSION_MATRIX.md` | Phase 4C matrix write-up | Claims **`53/53 PASS`** (`48` detailed rows in `2.1`–`2.9`; **5 summary-only `localhost:3000` UI rows lack detailed evidence**); `BUILD-01` cites `40/40` local tests | **Reconciled — UI rows undocumented** |
| Latest local suite (`redesign/pixel-rpg-v2-final`) | Local Node + PGlite (`0001`–`0013`) | **`43/43` passing** | **Current authoritative local result** |
| `docs/character/CHARACTER_VISUAL_QA.md` | Phase 5C browser visual/screenshot QA | No Playwright/Chromium available | **`NOT TESTED`** |

---

## 6. Public Repository Privacy Review

- **Scanned in `redesign/pixel-rpg-v2-final` HEAD:** Zero API keys, zero JWTs (`eyJ...`), zero `service_role` secrets, zero real user emails (only synthetic `@example.com` / `@evolvr.test`), and zero committed copies of `staging-live.mjs` or `staging_live_results.json`.
- **Redacted in HEAD:** All references to the staging project ref, production project ref, Supabase URLs, database hostnames, and local absolute workspace paths have been replaced with `<STAGING_PROJECT_REF>`, `<PRODUCTION_PROJECT_REF>`, `<STAGING_WORKSPACE>`, and `<PRODUCTION_WORKSPACE>`.
- **Important Git History Caveat:** Because this is a **public** repository, earlier published commits (e.g., `cb98ab2`) still contain those project references in Git history. No history rewrite or force-push was performed. Likewise, the unpushed local branch `staging/phase4b-verification` (`a2612ec`) contains raw test emails, UUIDs, `staging-live.mjs`, and `staging_live_results.json` — **do not push that branch publicly**.

---

## 7. Dependency Reproducibility & Complete Test Results

**Environment:** Windows, Node `v25.2.1`, npm `11.6.2`.

| Command | Exit Code | Result |
|---|---:|---|
| `npm ci --include=optional` | `0` | `added 474 packages, and audited 475 packages in 2m` (note: `npm audit` reported `21 vulnerabilities: 10 moderate, 9 high, 2 critical`; no unrequested dependency upgrades were made) |
| Windows native optional packages check | `0` | Present: `@next/swc-win32-x64-msvc`, `lightningcss-win32-x64-msvc`, `@tailwindcss/oxide-win32-x64-msvc`, `@unrs/resolver-binding-win32-x64-msvc` |
| Linux / WSL `npm ci` | `N/A` | **NOT TESTED** — WSL reports only `docker-desktop` (no Linux distro installed) |
| `npm test` | `0` | **`43` tests, `43` pass, `0` fail, `0` skipped** (`14,067.73 ms`; includes `0012` & `0013` PGlite suites and level `1/5/10/25/50/51` parity) |
| `npx tsc --noEmit --incremental false` | `0` | `0` type errors |
| `npm run lint` | `0` | `0` errors, `0` warnings |
| `npm run build` | `0` | Next.js `16.2.9` (Turbopack) compiled in `5.5s`, TS in `6.4s`, **`13/13` routes generated** in `1,486ms` |

---

## 8. Remaining Blockers Before Production Cutover / PR Sign-Off

1. **Migration `0013` pre-apply fixes & remote staging approval:** Fix study-reversal provenance lookup (`source_type = 'adjustment'`), confirm `service_role` execute grant, add `xp_amount <> 0` check, and align the rollback comment before applying `0013` to staging.
2. **Migration `0014` required for real five-attribute persistence:** Wire `complete_task`, `add_workout`, `add_study_session`, archive RPCs, and global level/rank to the canonical ledger (and switch `/profile` & `/analytics` off the `.limit(500)` client-side projection).
3. **Browser & WebGL visual QA (`NOT TESTED`):** Capture `1440×900`, `768×1024`, and `390×844` screenshots, verify Victory jump/idle animations, and verify Three.js GPU memory/FPS in a real browser.
4. **Phase 4C UI evidence gap:** Document or re-verify the 5 summary-only `localhost:3000` interactive UI checks referenced in `PHASE4C_APPLICATION_REGRESSION_MATRIX.md`.
5. **Linux clean-install verification (`NOT TESTED`):** Re-run `npm ci --include=optional` in a clean Linux container/CI runner (GitHub Actions) to confirm the prior Linux lockfile issue is resolved on Linux.
6. **Public Git history hygiene decision:** Decide separately whether project references in historical commits (already published on GitHub) require any follow-up; do not push `staging/phase4b-verification`.
7. **Dependency audit triage:** Review the `21` reported `npm audit` findings separately before production release (no unrequested upgrades applied here).
8. **README refresh:** Update the merged `README.md` (`03f54d0`) in a follow-up commit so it accurately reflects Next.js `16.2.9`, dual auth, and migrations `0001`–`0013`.
