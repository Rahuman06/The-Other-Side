# THE OTHER SIDE — Rendering Optimization Report

**Scope:** Phaser 3 WebGL/Canvas rendering pipeline (`GameScene`, `PuzzleObjectRenderer`, `CharacterAnimator`, `VisualEffectsManager`, `MenuScene`), full-screen HTML5 2D `BackdropRenderer`, and DOM compositor layers (`index.html`).

---

## 1. Bottlenecks Diagnosed via V8 CDP CPU Profiling & GPU Compositor Audit
1. **Phaser WebGL `Graphics` Per-Frame Triangulation:** Leaving `staticGridGraphics` (~450 tiles) and puzzle `Graphics` (~200 objects) intact on the display list forced `GraphicsWebGLRenderer` (`batchFillPath` + `earcut`) to re-tessellate ~1,000+ shapes every frame (`>85%` of CPU script time on Level 20).
2. **Real-Mobile GPU Compositor & MSAA Stalls:** `backdrop-filter: blur(8px)` on `.mobile-btn` forced per-frame WebGL framebuffer readback/blur on mobile GPUs, while 4× WebGL MSAA and per-frame full-screen 2D `createRadialGradient` calls saturated mobile tile memory.

---

## 2. Architectural Changes Implemented

### A. GPU `RenderTexture` Caching & Pre-Baked Animated Sprites (`GameScene.ts`, `PuzzleObjectRenderer.ts`, `CharacterAnimator.ts`)
- **`staticGridRT` (`depth: 2`) & `statePuzzleRT` (`depth: 14`):** Bake static grid geometry and state-driven puzzle geometry into cached GPU `RenderTexture`s and clear offscreen `Graphics` command buffers cleanly.
- **Pre-Baked Rotating Saw Sprites:** Cached saw blade textures (`__saw_real_*` / `__saw_shadow_*`) once per `cellSize`, animating rotation via `Phaser.GameObjects.Image.setRotation()`.
- **Pre-Baked Idle Stickman Sprites (`CharacterAnimator.ts`):** Cached stationary stickman textures per `(world, facing, cellSize)` as `Image` quads (`realIdleSprite` / `shadowIdleSprite`), eliminating idle character `earcut` tessellation while keeping full stride `Graphics` during active `120 ms` walks.
- **Cached Laser Raycasts & Label Diff Cache:** Runs `simulateLasers()` once per state change into `cachedLaserSegments`; `syncTextLabel()` skips unchanged `Text` updates; exit pulse outlines use `strokeRect`.
- **O(1) VFX Pools & Throttled Ambient Motes (`VisualEffectsManager.ts`):** Converted dust motes to `fillRect` quads, switched particle/shockwave/shard deletion to tail-swap `pop()`, and throttled `BALANCED` ambient updates cleanly.

### B. 2D Backdrop, Menu & Mobile Compositor Optimizations (`BackdropRenderer.ts`, `MenuScene.ts`, `index.html`, `config.ts`)
- Removed `backdrop-filter: blur(8px)` / `-webkit-backdrop-filter` from `.mobile-btn` and isolated layout/paint (`contain: layout paint style`).
- Disabled heavy hardware WebGL MSAA on touch-only coarse-pointer mobile (`antialias: !isTouchOnlyMobile`).
- Cached `getGameViewportRect` via `ResizeObserver`, added full-bleed `16:9` fast-path skip (`lastFastPathKey`), pre-baked base gradients into an offscreen `baseBgCanvas`, capped mobile backdrop DPR to `1`, and removed duplicate `MenuScene` particle overdraw when `#backdrop-canvas` is present.

---

## 3. Desktop Rendering Verification (`1440×900`, Unthrottled Edge)

| Scene | Baseline FPS (Avg / 1% Low) | Optimized FPS (Avg / 1% Low) | Baseline Script Time (`3s`) | Optimized Script Time (`3s`) | Script CPU Reduction |
| --- | --- | --- | --- | --- | --- |
| Main Menu | `143.35` / `135.14` | **`144.00` / `138.89`** | `1,664.15 ms` | **`922.47 ms`** | **`-44.6%`** |
| Level 16 | `120.40` / `71.43` | **`143.35` / `140.85`** | `2,574.69 ms` | **`422.44 ms`** | **`-83.6%`** |
| Level 20 | `74.33` / `47.85` | **`144.02` / `140.85`** | `2,906.45 ms` | **`1,060.87 ms`** | **`-63.5%`** |

Zero layout reflows (`layoutCount: 0`, `recalcStyleCount: 0`) during active gameplay windows.
