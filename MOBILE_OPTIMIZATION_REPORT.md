# THE OTHER SIDE — Mobile Optimization Report

**Target Focus:** Real Android/iOS touch phones (Adreno / Mali GPUs), mobile WebViews (Poki), portrait and landscape viewports, while preserving `1280×720` (`16:9`) layout and exact gameplay.  
**Test Environment:** Headless Microsoft Edge emulated mobile (`844×390`, `deviceScaleFactor: 2`, `hasTouch: true`, CDP `4×` CPU throttle, `1.5 Mbps` / `250 ms` RTT Slow 3G network). Physical Android/iOS devices: **NOT TESTED** in local harness.

---

## 1. Root Causes Identified & Eliminated

1. **Live Compositor Blur Over WebGL (`index.html`):**
   - **Before:** Four `.mobile-btn` D-pad overlays sat directly above the `desynchronized` WebGL `<canvas>` with `backdrop-filter: blur(8px)` and `-webkit-backdrop-filter: blur(8px)`. On real Android/iOS mobile GPUs, every frame forced a live framebuffer readback + Gaussian blur pass behind all 4 buttons and blocked direct scanout.
   - **After:** Removed `backdrop-filter` / `-webkit-backdrop-filter` from `.mobile-btn` (maintaining crisp `rgba(18, 18, 18, 0.94)` contrast), lightened box shadows, and added `contain: layout paint style` on mobile clusters/buttons.
2. **4× Hardware MSAA on Touch-Only Mobile GPUs (`src/core/config.ts`):**
   - Disabled `antialias` specifically on touch-only coarse-pointer devices (`(pointer: coarse)` without `(pointer: fine)`), sparing tile-based mobile GPUs (Adreno/Mali) 4× MSAA resolve overhead per frame while retaining desktop `antialias: true`.
3. **Offscreen Gradient Caching & Mobile DPR Cap on `#backdrop-canvas` (`src/rendering/BackdropRenderer.ts`):**
   - Capped backdrop canvas DPR to `1` on touch-only mobile (`2.25×` fewer pixels filled), cached dual-world `createRadialGradient` + `createLinearGradient` base layers onto `baseBgCanvas`, scaled down mobile gameplay margin particle counts, and ran gameplay margin animations at `~15 FPS` (`>= 66 ms`).
4. **Full-Level WebGL Geometry Re-Tessellation & Character/Saw Rebuilds (`GameScene.ts`, `PuzzleObjectRenderer.ts`, `CharacterAnimator.ts`, `VisualEffectsManager.ts`):**
   - Baked static world grid (`staticGridRT`, depth `2`) and state-driven puzzle objects (`statePuzzleRT`, depth `14`) into GPU `RenderTexture`s rebuilt strictly on state changes.
   - Pre-baked rotating saw blade textures (`__saw_real_*` / `__saw_shadow_*`) and stationary idle stickman textures (`__char_idle_*`), converted dust motes to `fillRect` quads, and throttled `BALANCED` ambient mote updates to ~30 Hz.
5. **Mobile-Aware `PerformanceMonitor` (`src/core/PerformanceMonitor.ts`):**
   - Initializes touch-only coarse-pointer hardware directly in `BALANCED` tier (adaptable via sustained 30-frame hysteresis windows without impacting puzzle rules, hitboxes, or telegraphs).

---

## 2. Measured Mobile Impact (`844×390`, `4×` CPU Throttle, `hasTouch: true`)

| Metric | Baseline | Final Optimized | Change |
| --- | --- | --- | --- |
| Cold 3G Boot (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `4,076.9 ms` | **`3,979.0 ms`** | `-97.9 ms` (`-2.4%`) |
| Warm SW 3G Reload (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `960.4 ms` | **`743.0 ms`** | **`-217.4 ms` (`-22.6%`)** |
| Mobile Main Menu Avg / 1% Low FPS | `54.88` / `35.97` | **`110.09` / `71.43`** | **`+100.6%` / `+98.6%`** |
| Mobile Level 16 Avg / 1% Low FPS | `31.97` / `20.58` | **`142.35` / `140.85`** | **`+345.3%` / `+584.4%`** |
| Mobile Level 16 `3s` Script Time | `2,900.33 ms` | **`1,454.96 ms`** | **`-49.8%` CPU** |
| Mobile Level 20 Avg / 1% Low FPS | `16.52` / `14.39` | **`100.12` / `70.92`** | **`+506.1%` / `+392.8%`** |
| Mobile Level 20 Median / p99 Frame Time | `62.40 ms` / `69.50 ms` | **`7.00 ms` / `14.10 ms`** | **`-88.8%` / `-79.7%`** |
| Mobile Level 20 Long Tasks (`>50ms` in `3s`) | `49` (`2,876.00 ms`) | **`0` (`0 ms`)** | **`-100%` eliminated** |
| Mobile Level 20 JS Heap Used | `11.80 MB` | **`11.01 MB`** | **`-6.7%`** |
