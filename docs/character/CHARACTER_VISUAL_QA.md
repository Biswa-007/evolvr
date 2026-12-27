# EVOLVR — Phase 5C Character Visual QA

> **Status:** `STATICALLY VERIFIED` / `BROWSER SCREENSHOTS NOT VERIFIED`  
> **Staging Host:** `<STAGING_PROJECT_REF>.supabase.co` (`http://localhost:3001`)  
> **Verification Date:** 2026-12-27

---

## 1. Environment Check & Screenshot Availability

| Tool | Result |
|---|---|
| `playwright` / `playwright-core` | **NOT INSTALLED** |
| `puppeteer` | **NOT INSTALLED** |
| `chromium` / `chromium-browser` / `google-chrome` | **NOT FOUND** |
| Chrome DevTools (`DevToolsActivePort`) | **NOT AVAILABLE** (`ENOENT`) |

Because no browser automation runtime is available inside this Linux workspace, **live rendered screenshots for `1440×900`, `768×1024`, and `390×844` have NOT been captured yet**. No screenshots or visual assertions are fabricated below.

---

## 2. Four Character Archetypes — Geometry & Silhouette Audit (Code Verified)

Source: [`src/components/three/VoxelAdventurer.tsx`](../../src/components/three/VoxelAdventurer.tsx), [`src/components/three/textures.ts`](../../src/components/three/textures.ts), [`src/components/progress/AvatarProvider.tsx`](../../src/components/progress/AvatarProvider.tsx).

| Archetype | Distinct Geometry & Accessories | Colour Palette | Gameplay Bonuses |
|---|---|---|---|
| **Wanderer** (`wanderer`) | Dark leather traveler hood/cowl, weathered tunic with cross-body leather strap, hip satchel (`[-0.36, 0.08, -0.06]`), back bedroll, leather arm wraps | Earthy olive `#3f463c`, leather `#5c4030`, warm amber `#b95c38` / `#e5a93e` | **None (cosmetic only)** |
| **Wayfarer** (`wayfarer`) | Long auburn hair locks, layered deep-teal travel coat with lower hem flare, chest scarf tail, explorer shoulder pads, compass insignia, sweeping gold-trimmed cloak | Deep teal `#1e3d42`, forest emerald `#347359`, muted gold `#e8b44c` | **None (cosmetic only)** |
| **Knight** (`knight`) | Steel great helm with gold crest & flowing crimson plume, layered breastplate relief, flared shoulder pauldrons, knee guards, crimson half-cape, cosmetic **longsword** (`slot-hand-right`) and **kite shield** (`slot-hand-left`) | Dark steel `#4a5364` / `#667185`, crimson `#8e2d30`, muted gold `#e0b04f` | **None (cosmetic only)** |
| **Angel** (`angel`) | Flowing golden hair, floating **halo** (`torusGeometry`), ivory-gold layered robe + lower skirt, winged gold shoulder mantle, **articulated left/right multi-feathered voxel wings** (5 feather plates per wing) | Ivory/pearl `#e8e2d5` / `#faf6ed`, gold `#f0c869`, pale wing `#fbf7ee` | **None (cosmetic only)** |

### Shared Standards Checked (Code Verified)
- Consistent total height (`~2.30` world units; soles anchored precisely at `y = 0` via `pelvis(0.72) + upperLeg(-0.36) + lowerLeg(-0.26) + foot(-0.05 - 0.05)`).
- Matching crisp `12×12` `NearestFilter` pixel face & torso textures (zero mipmap blur).
- Modular equipment slots wired (`headgear`, `outfit`, `shoulderLeft`, `shoulderRight`, `back`, `handLeft`, `handRight`, `fx`).
- Persistence via existing `AvatarProvider` `localStorage` key (`evolvr-avatar:<userId>`) with backward-compatible mapping (`male → wanderer`, `female → wayfarer`, unknown → `wanderer`).

---

## 3. Home Environment Audit (Code Verified)

Source: [`src/components/three/CampsiteScene.tsx`](../../src/components/three/CampsiteScene.tsx), [`src/components/three/HomeWorldHero.tsx`](../../src/components/three/HomeWorldHero.tsx), [`src/components/dashboard/HeroCard.tsx`](../../src/components/dashboard/HeroCard.tsx).

- Twilight sky dome shader (`#090f1e` zenith → `#18253d` mid → `#3b2832` horizon) + exponential fog (`#121928`).
- Foreground/midground/background layers: raised mossy voxel island & stepping stones → stone-ring campfire, camp log bench, adventurer (`scale=1.12`, `[2.08, 0, -0.05]`), weathered ruin archway with amber crystal → voxel pine ring → distant mountain cones.
- Balanced lighting: hemisphere fill (`1.1`), cool directional key (`1.3`), warm rim (`0.85`), character fill point light (`3.2`), flickering firelight.
- Left-to-right readability scrim protecting Player Header text while keeping the right-side campsite & character open.
- `EnvironmentBiome` prop ready for future archetype-specific biomes (`campsite | outpost | courtyard | temple`).

---

## 4. Required Browser Verification Checklist (Pending Browser Runtime)

| Check | Status |
|---|---|
| Render Wanderer, Wayfarer, Knight, Angel at `1440×900` | `NOT VERIFIED` (no browser binary) |
| Render all 4 archetypes at `768×1024` | `NOT VERIFIED` (no browser binary) |
| Render all 4 archetypes at `390×844` | `NOT VERIFIED` (no browser binary) |
| Home campsite full-page screenshots (`1440×900`, `768×1024`, `390×844`) | `NOT VERIFIED` (no browser binary) |
| Live avatar switching persistence across refresh | `NOT VERIFIED` (no browser binary) |
| Silhouette distinction confirmed on rendered pixels | `NOT VERIFIED` (no browser binary) |
| Zero horizontal overflow / console / WebGL errors | `NOT VERIFIED` (no browser binary) |

To complete this gallery, run Playwright or Chrome with remote debugging enabled (`chrome://inspect/#remote-debugging`) against `http://localhost:3001` and capture screenshots of `/` and `/profile`.

