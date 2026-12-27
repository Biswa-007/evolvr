# Evolvr

Level up your real life like an RPG character.

Evolvr is a full-stack gamified self-improvement platform that transforms workouts, study sessions, habits, and daily quests into server-authoritative RPG progression with a dark-fantasy pixel-art and Three.js experience.

---

## Tech Stack

- **Framework:** Next.js `16.2.9` (App Router, Turbopack)
- **UI:** React `19.2.4`, TypeScript `5`, Tailwind CSS `4`, Framer Motion, Lucide React
- **3D & Pixel Art:** Three.js (`0.182`), React Three Fiber, `@react-three/drei`, custom procedural voxel rigs & `12×12` pixel-art textures
- **Backend & Auth:** Supabase Auth (Email/Password + Magic Link), PostgreSQL, Row Level Security (RLS), `SECURITY DEFINER` RPCs
- **State & Charts:** Zustand `5`, Recharts `3`
- **Database Testing:** `@electric-sql/pglite` (disposable in-process PostgreSQL)

---

## Key Features

### Implemented
- **Dual Authentication:** Email/Password sign-in & sign-up plus passwordless Magic Link authentication, password reset flow (`/update-password`), and hardened redirect/callback handlers (`/auth/callback`, `/auth/recovery-callback`).
- **Server-Authoritative Progression (`0001`–`0012`):** All XP, stat increments, streaks, personal records, ladder promotions, and achievements are validated and executed server-side via hardened `SECURITY DEFINER` RPCs with pinned `search_path`, idempotency keys (`progression_idempotency`), input bounds, and soft-archive compensating reversals.
- **Workouts & Study Ladders:** Gym workout logger with Epley estimated 1RM PR detection and Exercise Rank Ladders (`Wood` → `Olympian`); Study logger with Subject Rank Ladders and focus heatmap.
- **Habits, Quests & Streaks:** Daily habits, non-repeatable one-off quests, timezone-aware local date tracking (`sync_user_timezone`), slacking warnings, and separate action vs. daily login presence streaks.
- **Three.js World & Four Character Archetypes:** Twilight campsite hero world on `/` and interactive 3D Character Viewer on `/profile` featuring **Wanderer**, **Wayfarer**, **Knight**, and **Angel** (cosmetic only, shared progression), adaptive quality tiers, `prefers-reduced-motion` support, and pixel-art WebGL error fallbacks.
- **Five-Attribute Character Stat Sigil (Projection):** Interactive pentagon Sigil (`STR`, `END`, `DEX`, `INT`, `DIS`) on `/profile` and `/analytics`, preserving legacy `physique` and `recovery` values separately in a read-only Legacy Archive.
- **Real Database-Backed Analytics:** Weekly XP growth, workout frequency, habit consistency, and stat balance dashboards powered by PostgreSQL aggregation RPCs.

### Planned / Pending Cutover
- **Canonical Persistent Five-Attribute Backend (`0013` / `0014`):**
  - `supabase/migrations/0013_core_attributes_ledger.sql` is **PGlite-verified locally only and has NOT been applied remotely** (neither staging nor production).
  - The visible Character Stat Sigil on `/profile` and `/analytics` currently computes a **client-side projection from legacy `xp_events`** (capped at the latest 500 events), and global level/rank still reads legacy `public.stats`.
  - Wiring existing activity RPCs (`complete_task`, `add_workout`, `add_study_session`, and soft-archive RPCs) directly to `core_attribute_xp_events`, `core_attributes`, and `daily_attribute_snapshots` — and switching visible global level/rank to the quadratic curve `round(100 + 35d + 1.5d²)` — requires future **migration `0014`**.
- **Migration Rollout Status:** Do **not** assume all 13 migrations are applied to production. Migrations `0001`–`0012` have been verified on the dedicated staging project; `0013` remains unapplied remotely; production rollout requires separate approval.
- **Browser / WebGL Visual QA:** Automated headless screenshot capture and live GPU FPS profiling for the Three.js scenes remain pending browser tooling.
- **Cardio & Sport Expansion:** Dedicated activity tables/RPCs for `END` (`run`/`walk`/`cycle`) and `DEX` (`sport`/`mobility`) are planned for future iterations.

---

## Application Routes

| Route | Purpose |
|---|---|
| `/` | Home dashboard with Three.js twilight campsite hero, daily quests, and recent activity |
| `/gym` | Workout logger, Exercise Rank Ladders, PR history, and body tab |
| `/study` | Study session logger, Subject Rank Ladders, and focus heatmap |
| `/habits` | Habit tracker with local-timezone streaks and consistency rates |
| `/analytics` | XP growth, workout frequency, habit consistency, and Character Stat Sigil |
| `/profile` | 3D Character Viewer, 4-archetype selector, Character Stat Sigil, Legacy Archive, and achievements |
| `/login` | Dual auth (Email/Password + Magic Link) |
| `/update-password` | Password reset completion |
| `/auth/callback` | Auth code/session callback handler |
| `/auth/recovery-callback` | Password recovery callback handler |

---

## Project Structure

```text
supabase/migrations/        13 SQL migration files (0001 → 0013; 0013 NOT applied remotely)
docs/
  ┣ architecture/           Progression model, XP economy, and dual-curve design docs
  ┣ character/              3D archetype & animation acceptance reviews
  ┣ performance/            Three.js performance & lifecycle review
  ┣ release/                Pre-PR final audit, canonical status, and migration readiness
  ┗ security/               Phase 4/4B/4C security audit and verification reports
src/
  ┣ app/(app)/              Authenticated pages: /, /gym, /study, /habits, /analytics, /profile
  ┣ app/login/              Email/Password + Magic Link authentication
  ┣ app/auth/               Callback and recovery route handlers
  ┣ components/three/       CampsiteScene, CharacterViewerScene, VoxelAdventurer, textures, quality
  ┣ components/progress/    CharacterStatSigil, AvatarProvider, BuildRadar
  ┣ components/dashboard/   HeroCard, QuestCard, TaskEditor, SlackWarningBanner
  ┣ components/gym/         WorkoutCard, WorkoutEditor, MuscleHeatmap
  ┣ components/study/       StudySessionCard, StudySessionEditor, FocusHeatmap
  ┣ components/habits/      HabitCard
  ┗ lib/                    supabase/ (client, server, middleware, queries), core-attributes.ts, xp-engine.ts, store.ts, types.ts
tests/evolvr-redesign/      Unit, auth-URL, timezone, PGlite 0012/0013, and dual-curve parity tests
```

---

## Setup & Commands

1. Copy `.env.local.example` to `.env.local` and configure your Supabase project URL and anon key (see [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md)).
2. Install dependencies cleanly:
   ```bash
   npm ci --include=optional
   ```
3. Run development server:
   ```bash
   npm run dev
   ```
4. Verification commands:
   ```bash
   npm test                                 # Unit + PGlite SQL security/parity suite
   npx tsc --noEmit --incremental false     # Full TypeScript typecheck
   npm run lint                             # ESLint check
   npm run build                            # Next.js Turbopack production build
   ```
