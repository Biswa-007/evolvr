# Evolvr Level Curves, Ranks & Pacing Model (`Phase 3`)

> **Scope:** Evaluation of existing curves, recommended Dual-Curve Progression Model (`Global Level` + `Attribute Levels`), Rank Tier taxonomy, sample calculations for Levels 1–50, and multi-month pacing simulations. *(Existing `xp-engine.ts` and `0003_math_functions.sql` remain untouched until migration phases execute.)*

---

## 1. Critique of Existing & Draft Curves

### 1.1 Legacy Production Curve (`0003_math_functions.sql`, `xp-engine.ts`)
- Formula: $\text{Cost}_{\text{stat}}(n) = \text{round}(100 \cdot n^{1.5})$ per stat, and $\text{Character Level} = \lfloor \frac{1}{5}\sum_{i=1}^{5} L_i \rfloor$.
- **Why it breaks down over months/years:**
  - Reaching Level 50 on a single attribute requires **`689,513` XP**.
  - Because Character Level is the **floor of the average of all 5 stat levels**, reaching Character Level 50 requires ~`689,513` XP in *every single stat* (`3,447,565` total XP!). At `250 XP/day`, that is **`13,790` days (37.8 years)**.
  - Meanwhile, early character levels take disproportionately long if a user focuses on gym + study + habits (`0` XP in unused stats drags down `floor(avg)`).

### 1.2 Phase 1 Planning Stub (`src/lib/core-attributes.ts` — historical; updated in pre-PR audit)
- Original Phase 1 formula: $\Delta_{\text{global}}(L) = 100 + 25(L - 1)$ over total Core XP.
- **Assessment:** Solves the `38-year` deadlock and gives crisp early feedback (`L5 = 550 XP`, `L10 = 1,800 XP`), **but** linear growth flattens too aggressively after Level 20 (`L50` only costs `1,325 XP` vs `L25 = 700 XP` — meaning a consistent user hits `Ascended Alpha` in ~4.5 months, compressing the endgame).
- **Pre-PR Audit Update:** `src/lib/core-attributes.ts` (`coreGlobalXpForNextLevel`) has been updated on `redesign/pixel-rpg-v2-final` to match the quadratic formula in Section 2 and `0013_core_attributes_ledger.sql`, with parity verified at levels `1, 5, 10, 25, 50, 51`. The visible global level in the live app still uses legacy `xp-engine.ts` / `public.character_level_for_user()` until canonical backend cutover (`0014`).

---

## 2. Recommended Dual-Curve Progression Model

Decouple **Global Character Level** (derived strictly from `totalCoreXp = sum(STR, END, DEX, INT, DIS)`) from **Individual Attribute Level** (derived from each attribute's own XP bucket), using smooth quadratic escalation:

1. **Global Character Level Cost (XP needed from Level $L \to L + 1$):**
   $$\Delta_{\text{global}}(L) = \text{round}\!\left(100 + 35(L - 1) + 1.5(L - 1)^2\right)$$
2. **Individual Attribute Level Cost (XP needed from Attribute Level $A \to A + 1$):**
   $$\Delta_{\text{attr}}(A) = \text{round}\!\left(60 + 20(A - 1) + 0.8(A - 1)^2\right)$$

### Why This Pairing Works

- **Week 1 Rewarding Start:** First session + daily habits (`100 XP`) hits **Global Level 2 on Day 1**. Reaching **Global Level 5 (`632 XP`)** takes ~3–6 days.
- **No Unbalanced Stat Penalty:** Because Global Level depends on `totalCoreXp` rather than `floor(avg)`, a specialist (e.g., lifter/runner/coder) isn't stuck at Lv 3 forever while an unused attribute sits at Lv 1.
- **Attributes Stay Vital:** Weapon/relic cosmetics (`Attribute Lv 10 / 25`), Radar build shape, `"Balanced Build"` achievements, and Archetype Prestige Badges all depend directly on **Individual Attribute Levels** ($\Delta_{\text{attr}}$), which scale ~45% cheaper than Global XP per bucket because total income splits across 5 attributes.
- **True Multi-Year Depth:** Early levels fly by (`100–350 XP`), mid-game builds steady cadence (`1,000–3,000 XP`), and endgame (`Gold Titan -> Ascended Alpha`, Lv 50+) represents **1.0 to 1.5+ years** of consistent real-life habit/training/study — prestigious without being mathematically impossible.

---

## 3. Exact Level Threshold Tables (Levels 1, 5, 10, 25, 50 & Apex)

### 3.1 Global Character Level Comparison

| Level | Legacy Model *(Avg 5 Stats @ `100*n^1.5`)* | Linear Stub (`core-attributes.ts`) Next / Cum | Proposed Global (`100 + 35d + 1.5d^2`) Next | Proposed Global Cumulative XP | Proposed @ 100 XP/d *(Casual)* | Proposed @ 220 XP/d *(Consistent)* | Proposed @ 350 XP/d *(Dedicated)* |
|---:|---:|---:|---:|---:|---:|---:|---:|
| **Lv 1** | `500` / `0` cum | `100` / `0` | **`100`** | **`0`** | Day 1 | Day 1 | Day 1 |
| **Lv 5** | `5,590` / `8,515` cum | `200` / `550` | **`264`** | **`632`** | ~6 days | ~3 days | ~2 days |
| **Lv 10** | `15,810` / `55,530` cum | `325` / `1,800` | **`537`** | **`2,468`** | ~25 days | ~11 days | ~7 days |
| **Lv 20** | `44,720` / `335,675` cum | `575` / `6,175` | **`1,307`** | **`11,053`** | ~3.7 mo | ~50 days | ~32 days |
| **Lv 25** | `62,500` / `594,045` cum | `700` / `9,300` | **`1,804`** | **`18,552`** | ~6.2 mo | ~84 days (~2.8 mo) | ~53 days |
| **Lv 35** | `103,530` / `1,398,025` cum | `950` / `17,425` | **`3,024`** | **`41,837`** | ~13.9 mo | ~6.3 mo | ~4.0 mo |
| **Lv 50** | `176,775` / `3,447,565` cum | `1,325` / `34,300` | **`5,417`** | **`103,108`** | ~2.8 yrs | ~15.6 mo | ~9.8 mo |
| **Lv 51** | *(Ascended Alpha)* | `1,350` / `35,625` | **`5,600`** | **`108,525`** | ~3.0 yrs | ~16.4 mo | ~10.3 mo |

### 3.2 Individual Attribute Level (`60 + 20(A-1) + 0.8(A-1)^2`)

| Attr Level | Next Level Cost | Cumulative Attr XP | Specialist Focus *(~100 XP/d in stat)* | Balanced Share *(~45 XP/d in stat)* | Legacy `100*n^1.5` Cum XP *(for comparison)* |
|---:|---:|---:|---:|---:|---:|
| **Attr 1** | `60` | `0` | Day 1 | Day 1 | `0` |
| **Attr 5** | `153` | `371` | ~4 days | ~8 days | `1,703` |
| **Attr 10** | `305` | `1,423` | ~14 days | ~32 days (~1 mo) | `11,106` |
| **Attr 25** | `1,001` | `10,419` | ~104 days (~3.5 mo) | ~232 days (~7.7 mo) | `118,809` |
| **Attr 50** | `2,961` | `56,879` | ~569 days (~1.6 yrs) | ~1,264 days (~3.5 yrs) | `689,513` |

---

## 4. Global Rank Tiers & Cosmetic Progression Ties

Retain the six recognizable dark-fantasy rank names and palette tokens from `xp-engine.ts` (`RANK_TIERS`) while expanding their functional role into progression unlocks:

| Rank Tier | Global Level Band | Min Cumulative XP | Token / Palette | Unlocks Tied to Rank Attainment |
|---|---:|---:|---|---|
| **Novice** | Lv 1 – 5 | `0` | `--rank-novice` | Starter `Wanderer`/`Wayfarer`, Dusk Camp backdrop, Novice Frame |
| **Iron Disciple** | Lv 6 – 10 | `~896` | `--rank-iron` | Iron Armor skin tier, Iron Border Crest, `"Iron Disciple"` Title |
| **Bronze Hunter** | Lv 11 – 20 | `3,005` | `--rank-bronze` | Hunter Cloak variant, Stone Watchtower Camp backdrop, `"Bronze Hunter"` Title |
| **Silver Warrior** | Lv 21 – 35 | `12,360` | `--rank-silver` | Silver Pauldrons outfit, Battle/Stance Pose unlock, Silver Emblem |
| **Gold Titan** | Lv 36 – 50 | `44,861` | `--rank-gold` | Gilded Vanguard Armor, Starlit Citadel backdrop, Gold Halo Aura |
| **Ascended Alpha** | Lv 51+ | `108,525` | `--rank-ascended` | Astral Sanctuary backdrop, Radiant Rune Aura, `"Ascended"` Prestige Frame |

### 4.1 Keeping Individual Attributes Relevant (Beyond Character Level)

- **Attribute Mastery Badges & Relics:** Reaching `Attr Lv 10` (`1,423 XP`) unlocks each domain's Tier 1 Relic/Cosmetic (Training Banner `STR`, Pathfinder Compass `END`, Twin Daggers `DEX`, Scholar Tome `INT`, Warden Lantern `DIS`); `Attr Lv 25` unlocks the Tier 2 Masterwork Relic.
- **Vanguard Balanced Honors:** Existing `balanced_build` achievement requires `min(all 5 Attr Levels) >= 5` and `max - min <= 3` — proving real multi-domain competence without holding Global Rank hostage.
- **Exercise & Subject Rank Ladders (`Wood III -> Olympian`):** Remain independent skill ladders (`exercise_ranks` via progressive Epley 1RM ratio; `subject_ranks` via logged mastery hours/focus blocks with the `0007` first-session `10 LP` bug fixed to scale cleanly with `duration_minutes`). Ladder promotions award **Ladder Emblems & Titles** rather than raw Global XP, avoiding double-counting.

---

## 5. Sample Level Calculation Walkthrough

**Player Scenario (`Consistent Adventurer` — Month 1, Day 11):**
- Daily habits cleared: 2× habits (`20 + 10 = 30 XP` -> `DIS`), plus a Medium Quest (`35 XP` -> `80% INT (28) / 20% DIS (7)`).
- Strength workout: 14 effective sets, 45 min -> `20 + 42 + 9 = 71 XP` (`80% STR = 57`, `20% DIS = 14`).
- Study session: 60 min Algorithms -> `45 XP` (`80% INT = 36`, `20% DIS = 9`).
- Sport session: 60 min Football -> `75 XP` (`70% DEX = 53`, `30% END = 22` by Hamilton split on `[52.5, 22.5]` -> `53 DEX`, `22 END` with priority order `STR > END > DEX > INT > DIS` or `exact weight`).
  - *Exact Hamilton check for `75 XP` (`70 DEX / 30 END`):*
    `DEX`: $75 \times 70 / 100 = 52.5 \to \text{base } 52$, remainder $0.5$.
    `END`: $75 \times 30 / 100 = 22.5 \to \text{base } 22$, remainder $0.5$.
    Tie breaks by `CORE_ATTRIBUTE_KEYS` index (`endurance` = 1 < `dexterity` = 2) -> **`23 END` + `52 DEX` = `75 XP` strictly.**
- **Total Day XP:** `30 + 35 + 71 + 45 + 75 = 256 XP` (`57 STR`, `23 END`, `52 DEX`, `64 INT`, `60 DIS`).
- After 10 such days (`~2,560 totalCoreXp`):
  - **Global Character Level:** `2,560 >= 2,468` (cumulative for Lv 10) and `< 2,468 + 537 = 3,005` -> **Level 10 (`92 / 537 XP`, `Iron Disciple`)**.
  - **Attribute Levels (`~512 XP` per balanced stat):** Each stat is `>= 371` (`Attr Lv 5`) and `< 371 + 153 = 524` -> **Level 5–6 across attributes**, naturally approaching the `balanced_build` milestone right alongside `Iron Disciple`.
