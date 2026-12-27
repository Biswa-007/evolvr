# Evolvr RPG v2 — Pre-PR Final Audit & Safety Review

**Audit Date:** 2026-12-28  
**Active Workspace:** Windows staging workspace (`evolvr-staging`; original workspace untouched)  
**Review Branch:** `redesign/pixel-rpg-v2-final` (local only — **NOT pushed, NO PR created, NO merge into `main`**)  
**Published Base Branch:** `origin/redesign/pixel-rpg-v2` at `cb98ab2` (left completely unchanged)  
**Remote Default Branch:** `origin/main` at `03f54d0` (left completely unchanged)

---

## Executive Requirement Matrix

| # | Requirement | Status | Summary |
|---:|---|---|---|
| 1 | Preserve workspace, branch isolation & `stash@{0}` comparison | **PASS** | `stash@{0}` preserved untouched (no `pop`/`drop`). Verified **0 unique Phase 5 source files** in `stash@{0}`. |
| 2A | Migration `0013` study-session reversal provenance | **PASS (PGlite)** | Verified study reversals (`source_type='adjustment'` matching positive `'study'` `xp_events` row on `user_id` + `source_id`) now reverse exact signed `bigint` `80% INT / 20% DIS` Hamilton split. Verified workout/task reversals reverse exact original attribute. Unverifiable adjustments remain unmapped (`skippedUnverifiedAdjustments`). |
| 2B | `backfill_core_attributes_from_legacy()` least-privilege grants | **PASS (PGlite)** | `PUBLIC`, `anon`, and `authenticated` revoked (`false`); explicit `service_role` execute grant guarded by `pg_roles` check (`true` when `service_role` exists). |
| 2C | Zero-value ledger constraint | **PASS (PGlite)** | Added `CHECK (xp_amount <> 0)` on `core_attribute_xp_events.xp_amount`; verified backfill skips `0` and direct `0` insert fails. |
| 2D | Forward-recovery & rollback comments | **PASS** | Updated `0013` recovery notes to cover both `legacy_seed` and `reversal` rows (`event_key like 'legacy:%'`), duplicate prevention, aggregate reconciliation, and snapshot rebuilding while preserving `public.xp_events` and `public.stats`. |
| 2E | Migration `0013` remote application | **NOT TESTED** | Strictly local PGlite only. **Not applied remotely** to staging or production. |
| 3 | Canonical five-attribute end-to-end persistence | **BLOCKED (Future `0014`)** | `/profile` and `/analytics` still project client-side from legacy `xp_events` (`.limit(500)`). Activity RPCs and global level/rank still use legacy `public.stats`. Migration `0014` is required. |
| 4 | README accuracy update | **PASS** | Updated `README.md` to reflect Next.js `16.5.3`, React `19.2.4`, dual auth, 4 Three.js archetypes, 5 canonical attributes (clearly marked projected), routes, commands, and migration status (`0013` unapplied remotely). |
| 5 | `npm audit` investigation & security patches | **PASS** | Pass 1 (`1a866ec`): `npm audit fix` (no `--force`) + lockfile optional wasm repair reduced **`21` → `3` vulnerabilities**. Pass 2 (`7af6f29`): exact upgrade of `next` and `eslint-config-next` `16.2.9 → 16.5.3` (`react`/`react-dom` unchanged at `19.2.4`) brought both `npm audit` and `npm audit --omit=dev` to **`0` vulnerabilities**. |
| 6 | Windows clean install & full suite | **PASS** | `npm ci --include=optional` (`0`), `npm audit` (`0`), `npm test` (`43/43`, `0` fail), `tsc` (`0`), `eslint` (`0` errors, `4` documented auth-reload warnings), `next build` (`13/13` routes, Next.js `16.5.3`). All `win32-x64-msvc` optional deps verified. |
| 6 | Linux / WSL clean install | **NOT TESTED** | WSL reports only `docker-desktop` (no Linux distro installed). |
| 7 | Public repository privacy & history hygiene | **PASS (HEAD) / BLOCKED (History)** | Zero secrets/JWTs/emails/project refs in HEAD. Earlier published commits still contain project refs (no history rewrite). Local `staging/phase4b-verification` remains unpushed. |
| 8 | Browser / WebGL visual QA | **NOT TESTED** | No Playwright/Chromium runtime available for Phase 5C screenshots/GPU FPS. |

---

## 1. Git Ancestry & Stash Comparison

```text
* <HEAD> (redesign/pixel-rpg-v2-final) fix(release): harden migration 0013, patch npm audit deps, refresh README & audit reports
* 49bde50 audit(release): final pre-PR audit, formula parity, doc reconciliation, and privacy redaction
*   4499911 Merge origin/main (README update) into redesign/pixel-rpg-v2-final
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

### `stash@{0}` Comparison (Preserved Untouched)
- `stash@{0}` message: `On staging/phase4b-verification: preserve staging/phase4b-verification uncommitted Phase 5 copy before final review`
- **15 untracked files (`stash@{0}^3`):** Byte-for-byte identical to `cb98ab2` (ignoring CRLF). **Zero** unique Phase 5 files.
- **16 tracked source/package files (`package.json`, `src/...`):** Byte-for-byte identical to `cb98ab2` (ignoring CRLF).
- **Only differences vs `cb98ab2`:**
  1. `package-lock.json` (69 lines): older Linux-mutated lockfile listing `lightningcss-linux-x64-gnu` directly (superseded by clean cross-platform lockfile).
  2. Unredacted Phase 4C markdown reports inherited from local `a2612ec` (`staging/phase4b-verification`), already redacted on `cb98ab2` and sanitized further on `redesign/pixel-rpg-v2-final`.
  3. Staging-only files inherited from `a2612ec` (`supabase/.gitignore`, `supabase/config.toml`, `tests/evolvr-redesign/staging-live.mjs`, `tests/evolvr-redesign/staging_live_results.json`) — excluded from public branch.
- `stash@{0}` was **not** popped or dropped.

---

## 2. Files Changed in This Correction Pass

| File | Change Summary |
|---|---|
| `supabase/migrations/0013_core_attributes_ledger.sql` | Added `CHECK (xp_amount <> 0)`, `bigint` Hamilton split & aggregate sums, verifiable provenance lookup for study/task/workout reversals, `skippedUnverifiedAdjustments` reporting for unclassifiable adjustments, portable `service_role` execute grant (`pg_roles` guard), and updated forward-recovery comments. |
| `tests/evolvr-redesign/phase5c.test.mjs` | Added `service_role` role test, verifiable workout/study/task reversals, odd partial study reversals (`+45` / `-22` / `-23` → `0/0`), unverified adjustment skipping (`skippedUnverifiedAdjustments = 4`), `CHECK (xp_amount <> 0)` test, and `has_function_privilege()` checks for `public`/`anon`/`authenticated`/`service_role`. |
| `README.md` | Replaced outdated README copy with accurate Next.js `16.2.9`, React `19.2.4`, dual auth, 4 archetypes, 5 attributes (projected), routes, commands, and migration status. |
| `package-lock.json` | Safe non-breaking `npm audit fix` (zero `package.json` changes) + `npm install --include=optional --package-lock-only` to fix missing `@emnapi/wasi-threads@1.2.3`. |
| `docs/architecture/MIGRATION_0013_FINAL_REVIEW.md` | Updated review items, PGlite matrix, and snapshot total (`80/0/0/40/30`). |
| `docs/release/PRE_PR_FINAL_AUDIT.md`, `CANONICAL_PROGRESSION_STATUS.md`, `DATABASE_MIGRATION_READINESS.md` | Updated final reports with exact SQL fixes, `npm audit` breakdown, lockfile repair note, stash comparison, and test results. |

---

## 3. Dependency Audit Results (`npm audit`)

### Before Fix
- **All dependencies:** `21` vulnerabilities (`10` moderate, `9` high, `2` critical)
- **Production only (`--omit=dev`):** `9` vulnerabilities (`2` moderate, `5` high, `2` critical)

### Action Taken (Minimal & Compatible)
1. Ran `npm audit fix` (without `--force`; `package.json` completely unchanged). Resolved **18 of 21** vulnerabilities, including:
   - Production: `cross-spawn` (`7.0.6 → 7.1.2`, **critical** via `cross-env` from `@react-three/drei`), `es-toolkit` (`1.48.1 → 1.54.0`, high via `recharts`), `nanoid` (`3.3.14 → 3.3.20`, high), `source-map-js` (`1.2.1 → 1.3.0`, high), `baseline-browser-mapping` (`2.10.38 → 2.11.46`, moderate), `semver` (`7.8.5 → 7.8.6`, moderate).
   - Dev-only: `brace-expansion`, `browserslist`, `js-yaml`, `zod`, `minimatch`, `@typescript-eslint/*`, `typescript-eslint`, `@tailwindcss/postcss`.
2. **Lockfile regression caught & repaired:** Immediately re-running `npm ci --include=optional` caught `Missing: @emnapi/wasi-threads@1.2.3 from lock file` (caused by `npm audit fix` updating `@tailwindcss/oxide-wasm32-wasi@4.3.5`). Running `npm install --include=optional --package-lock-only` restored the exact entry so `npm ci --include=optional` now passes cleanly (`EXIT 0`).

### Resolved Remaining Vulnerabilities (Pass 2 — Commit `7af6f29`)

Upgraded `next` and `eslint-config-next` with exact pins from `16.2.9` → `16.5.3` (`react@19.2.4` and `react-dom@19.2.4` unchanged, compatible with `next@16.5.3` peer dependencies):
- **`npm audit`:** `found 0 vulnerabilities` (exit `0`) — eliminated `next@16.2.9` (critical), `next/node_modules/postcss@8.4.31` (high, now `8.5.23`), and `sharp@0.34.5` (high, now `0.35.6`).
- **`npm audit --omit=dev`:** `found 0 vulnerabilities` (exit `0`).
- **Optional dependency note (`@img/sharp-wasm32@0.35.6 extraneous`):** Referenced as a dependency by optional platform packages `@img/sharp-freebsd-wasm32@0.35.6` and `@img/sharp-webcontainers-wasm32@0.35.6` inside `package-lock.json`. Under `npm ci --include=optional` on Windows, npm installs `@img/sharp-wasm32@0.35.6` while skipping the FreeBSD/WebContainers wrappers, causing `npm ls --depth=0` to label it `extraneous` (exit `0`). Harmless optional-dependency behavior; kept intact so FreeBSD/WebContainers installs remain valid.

### ESLint Warnings Introduced by `eslint-config-next@16.5.3` (Intentionally Kept)

Rule `@next/next/no-location-assign-relative-destination` flags 4 intentional full-page browser reloads at authentication/session boundaries (no global rule disable and no `eslint-disable` comments added):
- `src/app/login/LoginForm.tsx:122` (`handleSignIn`): full reload to `"/"` after `signInWithPassword()` so new Supabase auth cookies hit middleware/SSR and initialize a fresh Zustand store.
- `src/app/login/LoginForm.tsx:217` (`handleCreateAccount`): full reload to `"/"` when `signUp()` returns a live `data.session`, for the same cookie/hydration guarantee.
- `src/app/update-password/page.tsx:60`: full reload to `"/"` `1500ms` after `updateUser({ password })` succeeds so the updated recovery/auth session cleanly loads SSR routes.
- `src/lib/store.ts:470` (`signOut`): Zustand store action (outside React, `useRouter` unavailable) that does not manually clear all user slices in memory; `window.location.href = "/login"` guarantees a full purge of authenticated client state and cached RSC payloads across multi-user sessions.

---

## 4. Complete Post-Fix Verification Results

**Environment:** Windows, Node `v25.2.1`, npm `11.6.2` (executed sequentially **after** lockfile repair).

| Command | Exit Code | Result |
|---|---:|---|
| `npm ci --include=optional` | `0` | `added 474 packages, and audited 481 packages in 46s` (`found 0 vulnerabilities`) |
| `npm audit` / `npm audit --omit=dev` | `0` | `found 0 vulnerabilities` (both full and prod-only) |
| Windows native optional packages | `0` | Present: `@next/swc-win32-x64-msvc`, `@next/safe-image-optimization`, `@next/safe-image-optimization-win32-x64-msvc`, `lightningcss-win32-x64-msvc`, `@tailwindcss/oxide-win32-x64-msvc`, `@unrs/resolver-binding-win32-x64-msvc` |
| Linux / WSL `npm ci` | `N/A` | **NOT TESTED** — WSL lists only `docker-desktop` (no Linux distro installed) |
| `npm test` | `0` | **`43` tests, `43` pass, `0` fail, `0` skipped** (`15,060.09 ms`; includes `0012` + hardened `0013` PGlite suites & level `1/5/10/25/50/51` parity) |
| `npx tsc --noEmit --incremental false` | `0` | `0` type errors |
| `npm run lint` | `0` | `0` errors, `4` documented intentional auth-reload warnings (`@next/next/no-location-assign-relative-destination`) |
| `npm run build` | `0` | Next.js `16.5.3` (Turbopack) compiled in `2.1s`, TS in `4.4s`, **`13/13` routes generated** in `731ms` |

---

## 5. Privacy & Security Documentation Summary

- **Current branch (`redesign/pixel-rpg-v2-final`) HEAD:** Zero secrets, API keys, JWTs, real test emails, UUIDs, staging/production project refs, internal DB hostnames, or local workspace paths (`git grep` clean).
- **Historical published commits:** Earlier commits already on GitHub (`origin/redesign/pixel-rpg-v2`) may still contain previously exposed non-secret staging metadata. **No history rewrite or force-push was performed.**
- **Local `staging/phase4b-verification` (`a2612ec`):** Contains raw test emails, UUIDs, `staging-live.mjs`, and `staging_live_results.json`. **Do not push publicly.**
- **Security report reconciliation:** Phase 4 (`39/39`) and Phase 4B reports remain clearly labeled as superseded snapshots; Phase 4C reports distinguish the **`36` automated live staging checks** from the **5 undocumented summary-only `localhost:3000` UI items** and the current **`43/43`** local suite.

---

## 6. Remaining Blockers

1. **Migration `0013` staging apply:** Hardened and PGlite-verified locally, but **not yet applied remotely**. Requires explicit approval for staging.
2. **Migration `0014` for real canonical 5-attribute persistence:** Required before claiming the 5-attribute backend or new global XP curve is live end-to-end.
3. **Linux clean-install CI check (`NOT TESTED`):** No `.github/workflows` directory exists yet; run `npm ci --include=optional` in a clean Linux runner before final production sign-off.
4. **Browser & WebGL visual QA (`NOT TESTED`):** Capture `1440×900`, `768×1024`, and `390×844` screenshots and verify animations/GPU FPS in a real browser.
5. **Phase 4C UI evidence gap:** Document or re-verify the 5 summary-only `localhost:3000` UI items referenced in `PHASE4C_APPLICATION_REGRESSION_MATRIX.md`.
6. **Live auth verification for `update-password` / `LoginForm` navigation:** Before ever refactoring the 4 intentional full-page reloads to `router.replace`/`router.refresh`, test end-to-end against live Supabase auth cookies and multi-user sign-out state resets.
