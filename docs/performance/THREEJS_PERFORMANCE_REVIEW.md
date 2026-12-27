# EVOLVR — Phase 5C Three.js Performance Review

> **Status:** `ARCHITECTURE & HTTP VERIFIED` / `GPU RUNTIME FPS NOT VERIFIED`  
> **Verification Date:** 2026-12-27

---

## 1. Real Measured Localhost HTTP Timings (`http://localhost:3001`)

Measured with `curl` against the running Next.js dev server (server SSR/HTTP response only — **NOT** client GPU frame times):

| Route | HTTP Status | TTFB | Total | Payload Bytes |
|---|---:|---:|---:|---:|
| `/` | `200` | `26.3 ms` | `27.2 ms` | `25,176` |
| `/profile` | `200` | `54.6 ms` | `55.2 ms` | `25,862` |
| `/habits` | `200` | `28.4 ms` | `29.0 ms` | `25,562` |
| `/gym` | `200` | `26.8 ms` | `27.5 ms` | `25,541` |
| `/study` | `200` | `69.0 ms` | `70.7 ms` | `25,184` |
| `/analytics` | `200` | `70.4 ms` | `71.2 ms` | `27,177` |
| `/login` | `200` | `72.7 ms` | `73.7 ms` | `18,405` |

---

## 2. Performance & Lifecycle Architecture Audit (Code Verified)

| Budget / Safeguard | Implementation | Status |
|---|---|---|
| **One active WebGL Canvas per visible view** | Home mounts `CampsiteScene` inside `HomeWorldHeroBackdrop`; `/profile` mounts `CharacterViewerScene` inside `CharacterViewer`. App routes unmount cleanly when navigating. Zero other routes load Three.js. | `CODE VERIFIED` |
| **Lazy client-only loading (SSR safe)** | Both scenes imported via `next/dynamic(..., { ssr: false })`. Production build (`13/13` static pages) succeeds with zero SSR window/WebGL errors. | `BUILD VERIFIED` |
| **Adaptive quality tiers** | `HIGH` (`dpr [1,2]`, shadows `1024`, `24` embers / `18` motes), `MEDIUM` (`dpr [1,1.5]`, shadows `512`, `14` / `10`), `LOW` (`dpr [1,1]`, shadows off + contact disc, `6` / `5`, `antialias: false`, parallax off). | `CODE VERIFIED` |
| **Instanced particles** | Campfire embers & pedestal motes each use a single `InstancedMesh` draw call. | `CODE VERIFIED` |
| **Paused when hidden** | `IntersectionObserver` (`useInView`) + `document.visibilityState` (`usePageVisible`) drive `frameloop={active ? "always" : "never"}`. | `CODE VERIFIED` |
| **Zero React state inside render loops** | All `useFrame` callbacks mutate Three.js refs directly. | `CODE VERIFIED` |
| **Resource disposal** | All procedural `CanvasTexture`, `MeshStandardMaterial`, `MeshBasicMaterial`, `ShaderMaterial`, and `BufferGeometry` instances are disposed in `useEffect` cleanup. | `CODE VERIFIED` |
| **WebGL context loss & ErrorBoundary** | `webglcontextlost` / `webglcontextrestored` listeners + `ThreeErrorBoundary` seamlessly fall back to static pixel-art SVGs & `journey-dusk.webp`. | `CODE VERIFIED` |
| **`prefers-reduced-motion`** | `usePrefersReducedMotion()` disables parallax, ember rise, flame flicker, idle sway, variations, and Victory jump motion. | `CODE VERIFIED` |
| **No heavy post-processing** | Zero bloom passes, SSAO, or screen-space shaders. | `CODE VERIFIED` |

---

## 3. Measurements Not Yet Verified (Requires Browser Runtime)

| Metric | Status |
|---|---|
| Client FPS & frame time on Home (`1440×900`, `768×1024`, `390×844`) | `NOT VERIFIED` (no Chromium/Playwright binary available) |
| Client FPS & frame time on `/profile` while orbiting | `NOT VERIFIED` (no Chromium/Playwright binary available) |
| WebGL memory/draw-call delta across 20+ archetype switches | `NOT VERIFIED` (no browser runtime) |
| Actual GPU context-loss simulation & recovery | `NOT VERIFIED` (no browser runtime) |
| Forced no-WebGL fallback visual check | `NOT VERIFIED` (no browser runtime) |

### Suggested Follow-Up Once Browser Tooling Is Available
1. Record `renderer.info.memory` (`geometries`, `textures`) before and after 20 rapid Wanderer → Wayfarer → Knight → Angel switches on `/profile` to confirm zero GPU leaks.
2. Record Chrome Performance trace FPS on desktop and throttled mobile CPU (`4×`).
3. Simulate `WEBGL_lose_context` to verify pixel-art fallback appears cleanly without console errors.

