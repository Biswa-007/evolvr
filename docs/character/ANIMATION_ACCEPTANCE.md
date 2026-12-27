# EVOLVR — Phase 5C Animation Acceptance

> **Status:** `LOGICALLY VERIFIED (CODE AUDIT)` / `RENDERED FRAMES NOT VERIFIED`  
> **Source:** [`src/components/three/VoxelAdventurer.tsx`](../../src/components/three/VoxelAdventurer.tsx)  
> **Verification Date:** 2026-12-27

---

## 1. Articulated Rig Hierarchy

The old torso-only bounce has been replaced with a unified coordinated pivot tree:

```text
rootRef (drives full-body Victory jump root.position.y & Angel idle float)
└── pelvisRef (y = 0.72; drives crouch/landing squash & Wanderer weight shift)
    ├── lUpperLegRef → lLowerLegRef → lFootRef (soles flush at local y = 0)
    ├── rUpperLegRef → rLowerLegRef → rFootRef (soles flush at local y = 0)
    └── torsoRef
        ├── headRef (+ haloRef for Angel)
        ├── backRef (+ lWingRef / rWingRef for Angel)
        ├── lUpperArmRef → lForearmRef (+ Knight shield slot)
        └── rUpperArmRef → rForearmRef (+ Knight sword slot)
```

- Zero disconnected limbs.
- Zero React state updates inside `useFrame`.
- Zero un-disposed GPU textures or materials on variant switch (`useEffect` cleanup calls `.dispose()` on every texture and material).

---

## 2. Full-Body Victory Jump Specification (`1.60s` One-Shot)

| Phase | Time Window | Root Y | Legs / Knees | Arms / Archetype Flourish |
|---|---|---|---|---|
| **Anticipation** | `0.00–0.24s` | `0.00` (planted) | `hipX -0.45`, `kneeX +0.85`, `ankleX -0.40`, `pelvisY -0.14` | Coiled arms (`+0.45`), torso forward (`+0.22`) |
| **Takeoff & Airborne** | `0.24–0.96s` | Parabola `4u(1-u) × 0.72` (**both feet leave pedestal**) | Takeoff extension transitioning to apex knee bend (`+0.62`) | **Knight:** sword raised high (`rArmX -2.65`). **Angel:** wings spread (`+0.58`) & arms outstretched. **Wayfarer:** heroic fist pump & tilt. **Wanderer:** cheerful double-arm leap. |
| **Landing** | `0.96–1.20s` | `0.00` (reconnected) | Impact squash (`pelvisY -0.15`, `kneeX +0.92`) | Arms begin lowering |
| **Recovery** | `1.20–1.60s` | `0.00` | Smoothly damped to `0` | Smoothly damped to Idle |

Repeated triggers reset `victoryTimeRef.current = 0` cleanly via `useEffect([animation, actionTrigger])` and immediately cancel any active idle variation.

---

## 3. Common Idle Variation State Machine

- Cooldown-gated (`7.5–12.0s` between variations, `2.4s` sine-enveloped blend).
- Immediately cancelled when switching to `inspect` or `victory`.
- Frozen cleanly when `prefers-reduced-motion` is enabled.

| Archetype | Base Idle | Cooldown-Gated Variation |
|---|---|---|
| **Wanderer** | Calm breathing, gentle look sway | Shifts weight (`pelvisX`), looks around, left hand dips toward hip satchel |
| **Wayfarer** | Confident slight torso turn, steady cloak sway | Gazes toward horizon, right hand sweeps across cloak collar |
| **Knight** | Controlled breathing, grounded posture | Straightens chest, checks forearm/gauntlet, steadies sword hand |
| **Angel** | Gentle breathing, slow wing flap, floating halo | Subtle full-body hover (`+0.14`), wider wing spread, serene tilt |

---

## 4. Known Frame-Inspection Status & Remaining Items

| Acceptance Check | Status |
|---|---|
| Victory jump lifts entire character root (`root.position.y`) | `CODE VERIFIED` / `FRAME NOT VERIFIED` |
| Feet visibly leave pedestal in takeoff & airborne frames | `NOT VERIFIED` (requires browser screenshot capture) |
| Visible knee & torso compression on landing frame | `NOT VERIFIED` (requires browser screenshot capture) |
| Clean return to original position after repeated triggers | `CODE VERIFIED` / `FRAME NOT VERIFIED` |
| Archetype switch during/after animation does not corrupt rig | `CODE VERIFIED` (refs stay consistent; `useEffect` resets timer) |
| `prefers-reduced-motion` suppresses jump/float/sway | `CODE VERIFIED` / `BROWSER NOT VERIFIED` |

**Note:** Subtle foot-ground contact check during the Wanderer weight shift (`pelvisX = 0.05`) and Angel wing/cloak clipping at extreme `OrbitControls` angles should be visually inspected once browser screenshots are captured.

