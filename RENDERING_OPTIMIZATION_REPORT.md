# THE OTHER SIDE — Rendering Optimization Report

**Scope:** Phaser 3 WebGL/Canvas rendering pipeline (`GameScene`, `PuzzleObjectRenderer`, `CharacterAnimator`, `VisualEffectsManager`, `MenuScene`) and full-screen HTML5 2D `BackdropRenderer`.

---

## 1. Bottlenecks Diagnosed via V8 CDP CPU Profiling
V8 sampling CPU profiling on emulated mobile Level 20 revealed that **>85%** of main-thread script execution occurred inside Phaser's `GraphicsWebGLRenderer` (`batchFillPath`, `earcut` triangulation, `batchLine`), because Phaser `Graphics` objects re-tessellate their entire command buffer every frame whenever left intact on the display list.

---

## 2. Architectural Changes Implemented

### A. Two-Layer Static Baking (`src/scenes/GameScene.ts`)
1. **`staticGridRT` (`Phaser.GameObjects.RenderTexture`, depth `2`):** Renders all floor tiles, walls, masonry inner bevels, and static/dynamic surprise hazards onto a single cached GPU framebuffer texture in `renderStaticGrids()`, clearing `staticGridGraphics` immediately afterward so zero `Graphics` draw commands replay per frame. Re-baked strictly on `init`, `resize`, `surprise`, `inversion`, or `respawn`.
2. **`statePuzzleRT` (`Phaser.GameObjects.RenderTexture`, depth `14`):** Renders all move-state puzzle objects (`renderStateElements`) strictly when `this.isPuzzleDirty === true` (move committed, respawn, surprise, world inversion, or resize) and clears `statePuzzleGraphics`.
3. **Cached Laser Raycast (`PuzzleObjectRenderer.ts`):** `simulateLasers()` executes once per dirty state update into `this.cachedLaserSegments`; the animated layer only renders beams and shimmer from those cached endpoints.

### B. Elimination of Hot-Loop Triangulation & Text Thrash (`PuzzleObjectRenderer.ts`, `CharacterAnimator.ts`, `VisualEffectsManager.ts`)
- **Pre-Baked Saw Blades:** Static circular saw geometry (`disk + 8 teeth + hub + bolt`) generated once per `cellSize` into GPU textures (`__saw_real_*` / `__saw_shadow_*`) and rotated via `Phaser.GameObjects.Image.setRotation()` instead of tessellating 13 polygons per saw per frame.
- **Stationary Character Geometry Cache (`CharacterAnimator.ts`):** Stickman vector geometry is re-drawn only when walk phase (`walkPhase`), facing direction, or `cellSize` changes. Idle breathing floats via lightweight transform `.y` positioning without `clear()` / re-tessellation.
- **Label Diff Cache (`syncTextLabel`):** Exit and bomb countdown labels cache `{ text, color, alpha, visible, x, y, fontSize }` and skip Phaser `Text` texture/style dirties when unchanged.
- **Exit Pulse Outline & Micro-Motes:** Replaced per-frame `strokeRoundedRect` on pulsing exit outlines with `strokeRect`, and replaced 48 per-frame `fillCircle` ambient dust motes (`2–4 px`) in `VisualEffectsManager` with `fillRect` quads (`earcut` elimination).
- **O(1) Particle Swap-Pop Removal (`VisualEffectsManager.ts`, `CharacterAnimator.ts`):** Replaced `Array.splice(i, 1)` inside particle/shockwave/shard loops with tail-swap `pop()`, and guarded `.clear()` calls (`hadActiveParticles`, `hadAmbientMotes`, `hadActiveShards`) when pools are empty.

### C. Dual-Canvas 2D Backdrop Optimization (`src/rendering/BackdropRenderer.ts` & `MenuScene.ts`)
- Replaced per-frame `document.querySelector('#game-container canvas').getBoundingClientRect()` queries with ResizeObserver + cached `cachedVpRect`.
- Added early fast-path skip (`lastFastPathKey`) in `'game'` mode when `!vp.hasSurround`.
- Cached horizontal `edgeWash` and center `auraGrad` `CanvasGradient` objects across frames and replaced 6 per-frame orb `createRadialGradient` calls with dual translucent circles.
- Throttled backdrop frames cleanly via `PerformanceMonitor` (`>= 33 ms` in `'game'` mode with surround, `16 / 33 / 50 ms` on menu by tier) and eliminated `MenuScene`'s redundant 28-particle Phaser overlay when `#backdrop-canvas` is present.

---

## 3. Desktop Rendering Verification (`1440×900`, Unthrottled Edge)

| Scene | Baseline FPS (Avg / 1% Low) | Optimized FPS (Avg / 1% Low) | Baseline Script Time (`3s`) | Optimized Script Time (`3s`) | Script CPU Reduction |
| --- | --- | --- | --- | --- | --- |
| Main Menu | `143.35` / `135.14` | `144.02` / `140.85` | `1,664.15 ms` | `934.06 ms` | **`-43.9%`** |
| Level 16 | `120.40` / `71.43` | `144.02` / `140.85` | `2,574.69 ms` | `682.38 ms` | **`-73.5%`** |
| Level 20 | `74.33` / `47.85` | `143.36` / `140.85` | `2,906.45 ms` | `1,253.62 ms` | **`-56.9%`** |

Zero layout reflows (`layoutCount: 0`, `recalcStyleCount: 0`) during active gameplay windows.
