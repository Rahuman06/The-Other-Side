# THE OTHER SIDE — Mobile Optimization Report

**Target Focus:** Mid-range & low-end Android phones, mobile WebViews (Poki), and iOS/Android viewports while keeping desktop `1280×720` (`16:9`) fidelity and gameplay identical.  
**Test Environment:** Headless Microsoft Edge emulated mobile (`844×390`, `deviceScaleFactor: 2`, CDP `4×` CPU throttle, `1.5 Mbps` / `250 ms` RTT Slow 3G network). Real physical devices (including Redmi 13 5G / iOS Safari): **NOT TESTED**.

---

## 1. Root Causes Hurtful to Mobile Frame Pacing
1. **Unthrottled 16-to-144Hz Full-Puzzle Geometry Re-Tessellation (`src/scenes/GameScene.ts`, `src/rendering/PuzzleObjectRenderer.ts`):** Level 20 (`15×15 × 2 = 450` tiles + ~200 puzzle shapes) rebuilt and re-triangulated (`earcut`) static floor/wall tiles and static puzzle objects every frame inside Phaser WebGL `Graphics`, saturating a `4×`-throttled CPU (`62.4 ms` median frame, `49` Long Tasks >50 ms in 3s).
2. **Spinning Saw Polygon Rebuild (`src/rendering/PuzzleObjectRenderer.ts`):** Four animated saw blades each rebuilt 13 polygons/circles per frame (8 curved teeth paths + 5 circles).
3. **Full-Screen `#backdrop-canvas` Layout Reads & Overdraw (`src/rendering/BackdropRenderer.ts`):** Executed `document.querySelector('#game-container canvas').getBoundingClientRect()` on every animation frame, repainted exact `16:9` covered areas (`!vp.hasSurround`), and allocated per-frame `CanvasGradient` instances.
4. **Menu Particle Duplication (`src/rendering/MenuScene.ts`):** Drew 28 floating Phaser particles over the full-screen `#backdrop-canvas`.

---

## 2. Mobile Optimizations Implemented
1. **Baked GPU `RenderTexture` Caching (`GameScene.ts`):**
   - Static world grids (`staticGridRT` at depth `2`) and state-driven puzzle geometry (`statePuzzleRT` at depth `14`) are rendered once into GPU textures and cleared from `Graphics` command buffers, updating strictly when moves, surprises, world inversions, respawns, or viewport resizes occur.
2. **Pre-Baked Rotating Saw Textures (`PuzzleObjectRenderer.ts`):**
   - Cached saw blade graphics (`__saw_real_*`, `__saw_shadow_*`) once per `cellSize` as GPU sprites rotated smoothly in place via `setRotation()`.
3. **Conservative Adaptive Quality Tier Manager (`src/core/PerformanceMonitor.ts`):**
   - `HIGH` -> `BALANCED` -> `PERFORMANCE` tiers governed purely by sustained measured `deltaMs` over 45-frame rolling windows (`>26 ms` / `>40 ms` down, `<17.5 ms` / `<24 ms` up with 6 windows & cooldown hysteresis; ignores pause spikes `>140 ms`).
   - Adjusts decorative density only: `ambientMotesPerWorld` (`24 -> 10 -> 0`), `particleMultiplier` (`1.0 -> 0.55 -> 0.25`), `maxActiveParticles` (`96 -> 48 -> 24`), optional laser flicker/ambient sparks, and `backdropMinFrameMs` (`16 -> 33 -> 50 ms`).
   - **Never** alters puzzle logic, tick rates, collision, exit triggers, checkpoints, or hazard clarity.
4. **Mobile Controls & Viewport Sizing (`src/main.ts`, `BackdropRenderer.ts`):**
   - Cached `#backdrop-canvas` viewport bounds via `ResizeObserver` + `resize`/`orientationchange` (`dpr` capped at `1.5`), deduplicated responsive resize timers, and fast-skipped redundant `#backdrop-canvas` repaints on exact full-bleed `16:9` viewports.

---

## 3. Measured Mobile Impact (`844×390`, `4×` CPU Throttle)

| Metric | Baseline | Optimized | Change |
| --- | --- | --- | --- |
| Cold 3G Boot (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `4,076.9 ms` | `4,009.3 ms` | `-67.6 ms` (`-1.7%`) |
| Warm SW 3G Reload (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `960.4 ms` | `742.5 ms` | **`-217.9 ms` (`-22.7%`)** |
| Mobile Main Menu Avg / 1% Low FPS | `54.88` / `35.97` | **`95.24` / `71.43`** | **`+73.5%` / `+98.6%`** |
| Mobile Level 16 Avg / 1% Low FPS | `31.97` / `20.58` | **`130.72` / `71.43`** | **`+308.9%` / `+247.1%`** |
| Mobile Level 20 Avg / 1% Low FPS | `16.52` / `14.39` | **`80.97` / `48.08`** | **`+390.1%` / `+234.1%`** |
| Mobile Level 20 Median / p99 Frame Time | `62.40 ms` / `69.50 ms` | **`13.90 ms` / `20.80 ms`** | **`-77.7%` / `-70.1%`** |
| Mobile Level 20 Long Tasks (`>50ms` in `3s`) | `49` (`2,876.00 ms`) | **`0` (`0 ms`)** | **`-100%` eliminated** |
| Mobile Level 20 JS Heap Used | `11.80 MB` | **`9.20 MB`** | **`-22.0%`** |
