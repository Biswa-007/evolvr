# Evolvr Core Attribute Model, Build Radar & Character Identity (`Phase 3`)

> **Scope:** Canonical five-attribute RPG design (`STR / END / DEX / INT / DIS`), legacy data mapping rules, Character Build Radar snapshot model, and non-morphing visual character progression.

---

## 1. The Canonical Five-Attribute System

| Key | Code | Label | Primary Domain & Activities | RPG Archetype Identity |
|---|---|---|---|---|
| `strength` | `STR` | Strength | Resistance training, gym lifts, calisthenics, heavy labor | Vanguard / Warrior |
| `endurance` | `END` | Endurance | Running, walking, cycling, cardio, stamina conditioning | Ranger / Pathfinder |
| `dexterity` | `DEX` | Dexterity | Football, racket/court sports, coordination drills, agility, active mobility | Duelist / Acrobat |
| `intellect` | `INT` | Intellect | Deep study, technical focus blocks, reading, structured skill learning | Scholar / Strategist |
| `discipline` | `DIS` | Discipline | Habit consistency, planning, daily commitments, hard quests across domains | Warden / Sentinel |

> **Core Invariant:** Attributes measure *domain-specific effort accumulated over time* — never clinical biometrics, body fat, or IQ. Every activity earns integer slices across 1–2 relevant attributes whose sum strictly equals the activity's total XP (`allocateCoreAttributeXp` in `src/lib/core-attributes.ts`).

---

## 2. Legacy Attribute Evaluation & Non-Destructive Mapping Policy

### 2.1 Existing Database Schema vs. Target Schema

The live `0002_tables.sql` database constrains `stats.stat_type`, `xp_events.stat_type`, and `tasks.stat_type` to:
`('strength', 'discipline', 'endurance', 'physique', 'recovery')`.

These do **not** have a 1:1 semantic correspondence with the canonical system:

| Legacy `stat_type` | Canonical Target | Reliable Historical Mapping? | Policy & Justification |
|---|---|---|---|
| `strength` | `strength` (`STR`) | **Yes (100% reliable)** | Produced by `add_workout` (`source_type = 'workout'`) and Strength quests/habits. Maps directly with identical semantic meaning. |
| `endurance` | `endurance` (`END`) | **Yes (100% reliable)** | Produced exclusively by cardio/endurance tasks (`source_type = 'task'`). Maps directly to `END`. |
| `discipline` *(when `source_type = 'task'` or `'adjustment'`)* | `discipline` (`DIS`) | **Yes (reliable)** | Habit & commitment tasks tagged `discipline` retain their exact `DIS` identity. |
| `discipline` *(when `source_type = 'study'`)* | `intellect` (`INT`) *(80%)* / `discipline` (`DIS`) *(20%)* | **Conditionally provable via `source_type`!** | Because `add_study_session` (`0007:263-264`) explicitly wrote `source_type = 'study'` + `source_id = study_sessions.id`, every historical study XP event is unambiguously identifiable without guessing. |
| `physique` | **None — Legacy Archive** | **NO (Must NOT auto-map)** | `physique` tracked aesthetic/body-composition tasks, NOT athletic coordination or sports (`dexterity`). Silently converting `physique` to `DEX` would misrepresent user history. |
| `recovery` | **None — Legacy Archive** | **NO (Must NOT auto-map)** | `recovery` tracked hydration (`Drink 2L of water`), sleep, and passive rest, NOT cognitive study (`intellect`). Silently converting `recovery` to `INT` corrupts intellectual progression. |

### 2.2 Additive Architecture Decision (Migration Required: Yes)

**A schema migration (`0012+`) is required, and it MUST be strictly additive:**
- Legacy `public.stats` (`strength`, `discipline`, `endurance`, `physique`, `recovery`) and `public.xp_events` remain **intact and queryable** forever.
- We introduce new canonical tables (`core_attributes`, `core_attribute_xp_events`) restricted to `('strength', 'endurance', 'dexterity', 'intellect', 'discipline')`.
- Two clean transition options exist for historical XP, with **Explicit Deterministic Provenance** recommended:
  1. **Recommended — Provenance-Verified Seed + Preserved Legacy Archive:**
     - `STR` receives historical `strength` XP from `xp_events`.
     - `END` receives historical `endurance` XP from `xp_events`.
     - `INT` + `DIS` receive deterministic `80% / 20%` splits of historical `source_type = 'study'` `xp_events` (zero invented XP — exact sum preserved), plus `100%` of task-sourced `discipline` XP -> `DIS`.
     - `DEX` starts at `0` (cannot be inferred from `physique`).
     - `physique` and `recovery` remain visible on the Character Sheet inside a read-only **"Legacy Era Archive (v1)"** drawer whenever a user has `> 0` legacy XP in those categories, and continue rendering under a `"Legacy View"` toggle in Journey Chronicle history.
  2. **Clean-Cut Alternative:** Initialize all 5 new core attributes to `0` at cutover (`Era 2`) while rendering an Era 1/Era 2 switcher. *(More abrupt for existing early users; Option 1 preserves earned gym/study/habit history faithfully without faking DEX/INT).*

### 2.3 Impact on Existing Achievements & Analytics

- **`achievements` (`0006`):**
  - `first_workout`, `seven_day_streak`, `thirty_day_discipline`, `titan_tier` remain unaffected (activity/streak/ladder-based).
  - `level_10`: Updates cleanly to evaluate the new canonical Global Character Level (`LEVEL_AND_RANK_DESIGN.md`). Previously unlocked `user_achievements` rows are **never revoked** even if a user's numeric level definition shifts across eras!
  - `balanced_build`: Updates to evaluate `min(core_levels) >= 5` and `max(core_levels) - min(core_levels) <= 3` across the 5 canonical attributes once core progression launches; existing unlocks are preserved.
- **`JourneyHeatmap` & Analytics (`0009`):**
  - During compatibility transition, `JourneyHeatmap` (`analytics/page.tsx`) can inspect both `xp_events` (legacy) and `core_attribute_xp_events` keyed by `occured_at` in user TZ, clearly labeling legacy `physique`/`recovery` historical tiles in their original palette (`Legacy`) instead of dropping pre-cutover days.

---

## 3. Character Build Radar Data Model (`Prompt Section 7`)

```mermaid
flowchart LR
    Ledger["core_attribute_xp_events (append-only, user_id, attribute_key, xp_amount, source_kind, source_id, event_date_local, occurred_at)"]
    Agg["core_attributes (current total xp & derived level)"]
    Snap["daily_attribute_snapshots (user_id, snapshot_date, str_xp, end_xp, dex_xp, int_xp, dis_xp)"]
    RPC["get_character_build_radar(p_compare_days int default 30, p_as_of_date date default null)"]

    Ledger -->|"Same-TX upsert"| Agg
    Ledger -->|"Same-TX upsert for event_date_local"| Snap
    Agg & Snap & Ledger --> RPC
```

### 3.1 Query Capabilities Supported

1. **Current 5-Axis Build:** Read directly from `core_attributes` (`STR, END, DEX, INT, DIS`) mapped through the Attribute Level curve (`A = 1..∞`), plotted on a single shared max radius (`max(10, max(current_levels), max(previous_levels)) * 1.16`).
2. **Exact 30-Day Comparison Overlay:** Instead of subtracting a rolling `now() - 720h` JS timestamp window from `stats`, query `daily_attribute_snapshots` for `max(snapshot_date) <= today_local - p_compare_days` (with `0` fallback when no prior snapshot exists — because all writes are cumulative day-end totals!). This makes **"30 days ago"** exact to the calendar day (`YYYY-MM-DD`) in O(1) index lookup (`PK (user_id, snapshot_date)`).
3. **Time-Travel Historical Character Builds:** Passing `p_as_of_date = '2026-09-01'` returns the cumulative snapshot as of `2026-09-01` and its `-30d` baseline (`2026-08-02`), letting users inspect past training blocks.
4. **Per-Axis Drill-Down & Activity Contributions:** Selecting any pentagon axis (`STR`, `END`, `DEX`, `INT`, `DIS`) calls `get_attribute_breakdown(p_attribute_key, p_window_days)`:
   - Groups `core_attribute_xp_events` by `source_kind` (`workout`, `run`, `cycle`, `sport`, `study`, `reading`, `mobility`, `habit`, `quest`) -> exact XP & % share in window.
   - Joins recent events (`source_id`) to `workouts.name`, `study_sessions.subject`, `activity_sessions.title`, or `tasks.title` to display traceable real actions (`"Bench & Rows +48 STR"`, `"Algorithms Focus +36 INT"`).
5. **Legacy Queryability:** `legacy_stats` and legacy `xp_events` remain accessible via `get_legacy_build_summary()` so historical `physique` and `recovery` totals are never lost.

---

## 4. Character Visual Evolution & Identity (`Prompt Section 5`)

### 4.1 Invariant Character Principle

The base pixel adventurer silhouette (`24×32` `Wanderer` and `Wayfarer` sprites) remains **anatomically constant** across Levels 1 to 100+. Strength never bloats torso proportions; Physique no longer drives body-morph logic. Growth is expressed strictly through **crafted RPG equipment, titles, emblems, companions/aura effects, poses, and camp backdrops** layered cleanly over the fixed character rig.

### 4.2 Layered Loadout Slots & Unlock Architecture

| Layer / Slot | Visual Expression (Pixel Layer / UI) | Example Earned Progression Unlocks |
|---|---|---|
| **Base Sprite** | `Wanderer` / `Wayfarer` fixed `24×32` silhouette | Unlocked at signup; freely switchable (`profiles.avatar_id`, migrating out of `localStorage`) |
| **Armor / Outfit** | Pixel tunic -> leather harness -> iron pauldrons -> gilded vanguard cloak | Global Level milestones (`Lv 6`, `Lv 11`, `Lv 21`, `Lv 36`, `Lv 51`) |
| **Primary Relic / Tool** | Attribute-flavored off-hand/back gear (training banner, surveyor compass, twin daggers, arcane tome,warden lantern) | Reaching Attribute Level `10` / `25` in `STR`, `END`, `DEX`, `INT`, or `DIS` |
| **Portrait Frame & Emblem** | Border trim, corner rivets, corner rank crest | Global Rank Tier (`Novice` -> `Ascended Alpha`) & Ladder `Titan`/`Olympian` badges |
| **Camp / Scene Backdrop** | Dusk camp -> stone watchtower -> starlit citadel -> astral sanctuary | Streak & Chronicle milestones (`7d Action`, `30d Action`, `100 Tracked Days`, `Level 25`) |
| **Hero Stance / Pose & Aura** | Calm idle, ready-guard stance, subtle ember/star pixel halo (respects `prefers-reduced-motion`) | Prestige unlocks (`Balanced Build`, `Ascended Alpha`, multi-attribute Level 20+) |
| **Title Plaque** | Equipable character title under display name (e.g., `"Iron Disciple"`, `"Pathfinder"`, `"Balanced Vanguard"`) | Derived from Rank Tier + unlocked Achievement cosmetics |

### 4.3 Authoritative Persistence Model

- `cosmetics_catalog (id, slot, slug, name, description, asset_layer_path, unlock_rule_json, sort_order)`: static reference catalog managed by migrations.
- `user_cosmetics (user_id, cosmetic_id, unlocked_at, unlocked_reason)`: RLS read-only to user; inserted **exclusively** inside server `SECURITY DEFINER` progression RPCs alongside achievement evaluation.
- `character_loadout (user_id PK, avatar_id, outfit_id, accessory_id, backdrop_id, frame_id, aura_id, pose_id, title_cosmetic_id, updated_at)`: user updates equipped slots only via `equip_character_cosmetic(p_slot, p_cosmetic_id)` RPC, which validates ownership in `user_cosmetics` (preventing equipping locked items via raw API).
