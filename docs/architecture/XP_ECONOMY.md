# Evolvr XP Economy, Integrity & Streak Architecture (`Phase 3`)

> **Scope:** Authoritative XP reward rules, attribute splits, anti-exploit safeguards, Global vs. Attribute XP interaction, and Presence vs. Action Streak specification.

---

## 1. Core Economic Principles

1. **Zero-inflation effort parity:** 45 minutes of focused mental work, 45 minutes of resistance training, and a 45-minute endurance run represent comparable real-world dedication and should yield comparable XP bands (`~50–95 XP`), rather than letting repetitive click-tasks out-earn workouts or study.
2. **Strict Global = Sum(Attributes) invariant:** Every XP-granting action produces a positive integer total $T$ partitioned across canonical attributes (`STR, END, DEX, INT, DIS`) using the deterministic largest-remainder (Hamilton) method (`allocateCoreAttributeXp`). No "bonus global XP" exists outside attribute slices, so:
   $$\text{Total Global XP} \equiv \sum_{a \in \{\text{STR,END,DEX,INT,DIS}\}} \text{XP}_a$$
3. **Zero client trust:** Clients submit structured activity inputs (`duration_minutes`, exercise sets, `task_id`, modality, `client_request_id`) — **never** an XP number. PostgreSQL computes, caps, splits, and writes XP inside `SECURITY DEFINER` RPCs.
4. **Immutable ledger + idempotency:** Every reward writes append-only `core_attribute_xp_events` rows guarded by unique `(user_id, idempotency_key, attribute_key)`. Network retries return the recorded receipt without double-awarding.
5. **No login XP, no punishment:** Presence records (`0011`) grant `0 XP`. Missing a day or taking a rest day **never deducts XP, never lowers levels, and never triggers shame penalties** (the legacy `DAILY_XP_MINIMUM` / `useConsecutiveSlackDays` helpers are retired).

---

## 2. Evaluation of Current Rewards & Exploits Fixed

| Area | Legacy Formula (`0007`/`0008`/`0010`) | Vulnerability / Design Flaw | Proposed Phase 3 Fix |
|---|---|---|---|
| **Quests** | `10 / 30 / 75 / 150`; re-completable daily (`log_date = current_date`) | One-time `'major'` (`150 XP`) quests can be re-completed every UTC day; tasks can be mutated before completion | Retire quest cleanly upon completion (`completed_at` set, non-repeatable); freeze quest snapshot at completion |
| **Habits** | `10 / 30 / 75 / 150`; unlimited custom tasks per day | Adding 20 fake `'major'` habits mints `3,000 XP/day`; `150 XP` daily habit dwarfs a 60m workout | Habits use capped tiers (`10 / 20 / 35`) + small capped streak bonus (`+0..10 XP`); daily task+habit XP ceiling (`150 XP/day`) |
| **Workouts** | `greatest(40, sets * 18)` -> 100% `STR` | `0`-rep/empty workout earns `40 XP`; `100` fake sets earns `1,800 XP`; no cardio/sport routing | Validate working reps/duration (`>= 10 min`, `reps >= 1`), log-taper sets above 20, cap `120 XP/session`, `80% STR / 20% DIS` |
| **Study** | `greatest(15, round(min / 2))` -> 100% `DIS` | `0 min` awards `15 XP`; `10,000 min` awards `5,000 XP`; first new subject hardcodes `10 LP`; routed to `DIS` not `INT` | Require `duration >= 10 min` for full credit (tiny warm-up `5-9m = 5 XP`), cap `180 min/session` (`110 XP`), fix first-log LP, split `80% INT / 20% DIS` |

---

## 3. Canonical Effort-Grounded Reward Schedule

| Activity Category | Validated Effort Formula (Server SQL) | Floor / Session Cap | Attribute Split |
|---|---|---|---|
| **1. One-off Quests** | Canonical difficulty tier (`small = 15`, `medium = 35`, `hard = 75`, `major = 140`). Non-repeatable once cleared (`unique (task_id)` in `quest_completions`). | Min `15`, Max `140` per quest (`max 200 XP/day` from custom quests) | User-chosen primary (`80%` Primary / `20% DIS`) or `100% DIS` (`generalTaskSplit`) |
| **2. Recurring Habits** | Habit tier (`small = 10`, `medium = 20`, `hard = 35`) + capped consistency bonus: `least(10, floor(prior_streak / 7) * 2)`. Max `1` log per `(task_id, local_date)`. | `10–45 XP` per habit (`max 120 XP/day` across habits) | Default `100% DIS`; optional domain-linked habit uses `80%` Primary / `20% DIS` |
| **3. Strength Workouts** | Requires `duration >= 10 min` and `effective_sets >= 1` (`reps > 0`). Effective sets weight full up to 16 sets (`+4 XP/set`) then taper (`+1.5 XP/set` for sets 17–28), plus base `20 XP` + `least(20, floor(duration / 5))`. *(Example: 12 sets in 45 min = `20 + 48 + 9 = 77 XP`)* | Min `25` (`>=10m`), Cap `115 XP/session` | **80% `STR` / 20% `DIS`** |
| **4. Running, Walking & Cycling** | Cardio session (`run`, `walk`, `cycle`) validated by duration & intensity (`easy = 0.85x`, `moderate = 1.0x`, `vigorous = 1.25x`). Base modality rate: Walk `0.75 XP/min`, Cycle `1.05 XP/min`, Run `1.35 XP/min`. *(Example: 40m moderate run = `54 XP`; 60m cycle = `63 XP`; 45m walk = `34 XP`)* | Min `>= 10 min`, Cap `115 XP/session` | **80% `END` / 20% `DIS`** |
| **5. Football & Coordination Sports** | Team/court/skill sport (`football`, `basketball`, `tennis`, `martial_arts`, etc.) with `duration >= 15 min` and intensity factor (`0.85x / 1.0x / 1.2x`): `round(duration * 1.25 * intensity)`. *(Example: 60m football = `75 XP`)* | Min `>= 15 min`, Cap `115 XP/session` | **70% `DEX` / 30% `END`** |
| **6. Focus & Study Sessions** | Deep work / coding / academic study (`duration >= 10 min`). `round(duration * 0.75)` up to 120 min, tapered `+0.35 XP/min` from 121–180 min. *(Example: 60m = `45 XP`, 90m = `68 XP`, 120m = `90 XP`)* | Min `>= 10 min`, Cap `111 XP/session` | **80% `INT` / 20% `DIS`** |
| **7. Reading & Learning** | Non-fiction/skill reading or structured course work (`reading`, `course`). Shares exact time curve (`round(duration * 0.70)`) and shares the daily Cognitive XP budget with Study so neither category duplicates or undercuts the other. | Min `>= 10 min`, Cap `100 XP/session` | **80% `INT` / 20% `DIS`** |
| **8. Mobility & Active Recovery** | Dedicated active sessions (`stretching`, `yoga`, `foam_roll`, `breathwork`, `balance`) with `duration >= 10 min`: `round(duration * 0.85)` up to 60 min. **Contrast with Passive Rest Days:** taking a rest day earns `0 XP` (legitimate, zero penalty). | Min `>= 10 min`, Cap `55 XP/session` | **70% `DEX` / 30% `END`** *(physical mobility/coordination + light aerobic restoration; never routed to `INT`)* |

### 3.1 Anti-Exploit Daily Soft & Hard Ceilings

To preserve long-term RPG pacing and eliminate automated farming, server RPCs enforce per-local-day budgets (computed by summing today's `core_attribute_xp_events` in the user's validated local calendar day):

- **Daily Category Budgets:**
  - Tasks & Habits combined: `250 XP/day` cap (protects against creating dummy habits/quests).
  - Physical Training (Strength + Cardio + Sport + Mobility): `250 XP/day` full-rate soft cap (up to `320 XP/day` hard ceiling for marathon/tournament days).
  - Cognitive Learning (Study + Focus + Reading): `220 XP/day` full-rate soft cap (`max 300 min/day` credited; `260 XP/day` hard ceiling).
- **Global Daily Ceiling:** `650 XP/day` across all sources (`>2.5×` a dedicated athlete/scholar's real day). Beyond the cap, activities are **still logged cleanly** to workouts/study/tasks and preserve **Action Streak** & Exercise/Subject Ladders, returning `xpGained = 0` with `capReached = true`.
- **No Unchecked Edits / Deletions:** Workouts and study sessions remain editable/deletable for non-XP typos (notes/title) without changing XP, or hard-deleted only within a **15-minute undo window** via a compensating `-xp` `'reversal'` event (never mutating historical `'workout'` rows cleanly without trace).

---

## 4. Authoritative Backend Pipeline & Idempotency

```mermaid
sequenceDiagram
    participant Client
    participant RPC as PostgreSQL RPC (SECURITY DEFINER)
    participant Idem as idempotency_keys / task_logs
    participant Act as Domain Table (workouts / activity_sessions)
    participant Ledger as core_attribute_xp_events + core_attributes + daily_snapshots

    Client->>RPC: log_activity_session(modality, duration, metadata, client_request_id)
    Note over Client,RPC: Client NEVER passes XP amount or stat weights
    RPC->>RPC: Verify auth.uid() & resolve validated profiles.timezone -> v_local_date
    RPC->>Idem: INSERT (user_id, rpc_name, client_request_id) ON CONFLICT DO NOTHING
    alt Already processed
        Idem-->>RPC: Conflict -> return stored response_jsonb immediately
        RPC-->>Client: Cached receipt (zero duplicate XP)
    else New request
        RPC->>RPC: Validate bounds (duration, sets, daily caps) & compute total_xp
        RPC->>Ledger: Hamilton integer split across attributes -> INSERT slices + UPSERT core_attributes + daily_snapshots
        RPC->>Act: INSERT domain session row + update ladder / check achievements & cosmetics
        RPC->>Idem: Store response_jsonb
        RPC-->>Client: Authoritative JSON receipt
    end
```

### Required PostgreSQL Hardening Rules

- All progression RPCs use `SECURITY DEFINER SET search_path = public, pg_temp`.
- `REVOKE INSERT, UPDATE, DELETE ON core_attributes, core_attribute_xp_events, daily_attribute_snapshots, task_logs, exercise_ranks, subject_ranks, personal_records, user_achievements, user_cosmetics, character_loadout FROM PUBLIC, anon, authenticated`.
- `profiles.timezone` validated against `pg_catalog.pg_timezone_names` (synced via `sync_user_timezone(p_timezone)` or piggybacked inside `record_daily_presence`).

---

## 5. Dual Streak & Consistency Model (`Prompt Section 6`)

| Aspect | Presence Streak | Action Streak |
|---|---|---|
| **Trigger** | `record_daily_presence(p_timezone)` upon authenticated session hydration | Completing >= 1 habit, quest, workout, study/reading session, cardio, sport, or mobility activity |
| **XP Granted** | **None (`0 XP`, strictly isolated from XP ledger)** | Governed by activity schedule above |
| **Day Key** | `(now() at time zone v_tz)::date` stored on `daily_presence(user_id, presence_date)` | Local date `(occurred_at at time zone v_tz)::date` stored alongside UTC `occurred_at` |
| **Idempotency** | `UNIQUE (user_id, presence_date)` + `ON CONFLICT DO NOTHING` | Read dynamically across union of `task_logs`, `workouts`, `study_sessions`, `activity_sessions` (plus distinct dates -> 1 credit/day) |
| **Incomplete Today Rule** | Keeps streak alive if `yesterday` is present and `today` hasn't finished yet | Keeps streak alive if `yesterday` had an action and `today` hasn't finished yet |
| **Missed Day / Rest Day** | Breaks consecutive presence run cleanly after `23:59:59` local time passes; never deletes history or XP | Breaks consecutive action run cleanly without XP deduction, level drop, or shame UI copy |
| **Historical Data** | Zero fabricated backfill prior to `0011` rollout (`present_days = count(daily_presence)`) | Reconstructed purely from real recorded activity dates in user timezone |

### Rest Day & Timezone Edge Cases

1. **Legitimate Rest Days:** Rest days earn `0 XP` and are **not penalized**. Optionally in Phase 4+, users may explicitly mark `"Rest / Deload Day"` for journal clarity (`recovery/journal` note in Journey Chronicle) without inventing XP. Crucially: missing a day removes **zero XP** and **zero Rank/Level progress**.
2. **Midnight Crossing & Travel:** Activities anchor `event_date_local` at completion time using the user's validated `profiles.timezone` so a 23:40 local workout counts for `today` rather than tomorrow UTC, and travel across timezones never creates duplicate XP or impossible future-dated streaks (clamped to `+-14h` server UTC envelope).
3. **30-Day Consistency Metric:** `Active days · last 30 days = round(100 * count(distinct active local_dates in [today - 29, today]) / 30)` — **Action Streak / meaningful activity days only** (`daily_presence`-only logins are excluded from consistency %).
