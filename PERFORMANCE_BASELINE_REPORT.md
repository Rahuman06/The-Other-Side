# THE OTHER SIDE — Performance Baseline Report

**Audit Date:** 2026-11-30  
**Build Audited:** `master` @ `43c9d8f` (`dist/assets/index-DrmmszS7.js`, `dist/assets/phaser-0YPJO2g1.js`)  
**Benchmark Harness:** `perf-benchmark.mjs` (Headless Microsoft Edge + Chrome DevTools Protocol `Performance.getMetrics`, `PerformanceObserver('longtask')`, `HeapProfiler.collectGarbage`, `Emulation.setCPUThrottlingRate`, `Network.emulateNetworkConditions`)  

---

## 1. Architecture & Rendering Audit

### Engine & Canvas Topology
- **Phaser 3.88.2 (`Phaser.AUTO`, `transparent: true`, `desynchronized: true`, `1280×720`, `Phaser.Scale.FIT`):** Composites the transparent gameplay/UI canvas over a full-screen 2D `<canvas id="backdrop-canvas">` (`BackdropRenderer`) plus fixed DOM touch overlay (`#mobile-controls-root`).
- **Audio Engine:** Pure procedural Web Audio API synthesizer (`AudioContextManager` master limiter + `AtmosphericMusic` 4-layer drone/piano + `SoundEffects` capped at 6 voices). Zero external `.mp3`/`.wav` assets.
- **Visual Assets:** 100% procedural Phaser `Graphics` + procedural textures (`char_real`/`char_shadow`). Zero external image fetches.
- **Offline Cache:** Versioned Workbox-free custom Service Worker (`sw.js`) generated at build time.

### Confirmed Bottlenecks (Pre-Optimization Audit)
1. **CPU-Bound Full-Scene Re-Tessellation Every Frame (`src/rendering/PuzzleObjectRenderer.ts` + `src/scenes/GameScene.ts`):**
   - `PuzzleObjectRenderer.renderDynamicElements()` runs inside `GameScene.update()` on every animation frame, clearing and rebuilding geometry for **all 17 object types**—even completely stationary objects whose state changes only on player moves (`Doors`, `Switches`, `PressurePlates`, `DestructibleWalls`, `CollapsingFloors`, `MovableBlocks`, `LaserMirrors`, `LaserEmitters`, `LaserReceivers`).
   - `renderLaserBeams()` executes full grid ray-tracing (`session.puzzleManager.simulateLasers(...)`) on every frame (`60–144 Hz`) even while characters and mirrors are stationary.
   - `renderExit()` and `renderBombs()` invoke `Phaser.GameObjects.Text.setFontSize()`, `.setColor()`, `.setText()`, `.setDepth()`, and `.setPosition()` on every frame (`120+` times/sec), triggering unnecessary dirty checks / canvas text updates.
2. **Per-Frame Procedural Character Rebuilds (`src/rendering/CharacterAnimator.ts`):**
   - `CharacterAnimator.update()` calls `g.clear()` and regenerates all torso/limb/cap/head/eye paths for both characters every frame even when `!realIsWalking && !shadowIsWalking` (standing idle).
3. **Unthrottled 2D Backdrop Pipeline (`src/rendering/BackdropRenderer.ts`):**
   - Calls `document.querySelector('#game-container canvas').getBoundingClientRect()` on every `requestAnimationFrame` callback (`getGameViewportRect()`), causing repeated layout queries every frame.
   - Re-allocates ~20 `CanvasGradient` (`createRadialGradient` / `createLinearGradient`) objects and `rgba(..., ...toFixed(3))` template strings per frame.
   - Runs alongside `MenuScene.update()`'s Phaser particle loop (dual particle renderers running simultaneously on Main Menu), and still repaints in `'game'` mode on exact `16:9` viewports where `!vp.hasSurround`.
4. **GC Churn in Particle Arrays (`src/rendering/VisualEffectsManager.ts`):**
   - Uses `Array.splice(i, 1)` inside hot update loops and spawns new particle objects via object literals during laser/portal/saw updates without a fixed particle budget or adaptive quality scaling.
5. **Audio Timer & Voice-Counter Hygiene (`src/audio/AtmosphericMusic.ts`, `src/audio/SoundEffects.ts`):**
   - `AtmosphericMusic.synthesizePianoNote()` schedules an untracked `window.setTimeout(..., 3500)` not stored in `this.timerIds` (can fire after `stop()`).
   - `SoundEffects.trackVoice()` decrements `activeVoices` in **both** `osc.onended` AND a `window.setTimeout` fallback (double-decrement undercounts concurrent voices when both execute), while several multi-oscillator SFX (`playSwitch`, etc.) bypass `trackVoice()`.
6. **Bundle Size & Boot Sequencing (`vite.config.ts`, `src/main.ts`, `src/scenes/PreloadScene.ts`):**
   - `dist/` ships `1,817.65 KB` raw (`418.77 KB` gzipped), including non-immediately-needed scenes (`EndingScene`, `CinematicIntroScene`) in the main entry chunk.
   - `main.ts` `await`s `pokiBridge.init()` (up to `1500 ms` timeout on slow networks) before instantiating `Phaser.Game`.
   - `PreloadScene.create()` unconditionally adds a `250 ms` fade-out `delayedCall` before starting the first scene.

---

## 2. Measured Baseline Performance

*(Real measurements from `baseline-perf.json`; zero synthetic or estimated values.)*

### Bundle Footprint

| Output | Raw Total | Gzip Total | Entry JS (Raw / Gzip) | Phaser Chunk (Raw / Gzip) |
| --- | --- | --- | --- | --- |
| `dist/` (Standard / GitHub Pages) | `1,817.65 KB` | `418.77 KB` | `360.67 KB` / `83.81 KB` | `1,447.04 KB` / `331.87 KB` |
| `dist-poki/` (Poki Mode) | `1,817.72 KB` | `418.81 KB` | `360.67 KB` / `83.81 KB` | `1,447.04 KB` / `331.87 KB` |

### Desktop (`1440×900`, `deviceScaleFactor: 1`, unthrottled Edge)

| Scenario | Avg FPS | 1% Low FPS | Median Frame | p95 Frame | p99 Frame | Long Tasks (`>50ms`) | Script Time (`3s` window) | JS Heap Used |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Cold Boot (`domcontentloaded` -> First Scene Active) | — | — | — | — | — | — | — | `1,140.7 ms` boot |
| Main Menu (`MenuScene`) | `143.35` | `135.14` | `6.90 ms` | `7.10 ms` | `7.40 ms` | `0` (`0 ms`) | `1,664.15 ms` | `18.42 MB` |
| Level 16 (`The Wrong Reflection`) | `120.40` | `71.43` | `7.00 ms` | `13.90 ms` | `14.00 ms` | `0` (`0 ms`) | `2,574.69 ms` | `24.14 MB` |
| Level 20 (`The Impossible Dimension`, 15×15) | `74.33` | `47.85` | `13.90 ms` | `20.60 ms` | `20.90 ms` | `0` (`0 ms`) | `2,906.45 ms` (`96.9%`) | `12.95 MB` |

### Emulated Mobile (`844×390`, `deviceScaleFactor: 2`, `4×` CPU Throttle)

| Metric / Scenario | Measured Value |
| --- | --- |
| Cold Load (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `4,076.9 ms` |
| Warm Service Worker Reload (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `960.4 ms` |
| Mobile Main Menu (`3s`, `4×` CPU) | Avg **`54.88 FPS`** · 1% Low **`35.97 FPS`** · Median `20.80 ms` · p95 `20.90 ms` · p99 `27.80 ms` · Script `2,729.80 ms` · Heap `11.13 MB` |
| Mobile Level 16 (`3s`, `4×` CPU) | Avg **`31.97 FPS`** · 1% Low **`20.58 FPS`** · Median `27.90 ms` · p95 `34.80 ms` · p99 `48.60 ms` · Script `2,900.33 ms` · Heap `11.79 MB` |
| Mobile Level 20 (`3s`, `4×` CPU) | Avg **`16.52 FPS`** · 1% Low **`14.39 FPS`** · Median `62.40 ms` · p95 `69.40 ms` · p99 `69.50 ms` · **`49` Long Tasks (`2,876.00 ms`)** · Script `3,016.66 ms` · Heap `11.80 MB` |
| Repeated Restart / Hint / Modal Memory Endurance (6 cycles on L20) | Heap `6.94 MB` -> `8.04 MB` (**`+1.10 MB`** delta) |

### Physical Device Tests
- Real iOS / Android hardware (including Redmi 13 5G): **NOT TESTED** in local environment.

---

## 3. Top Optimization Priorities Identified

1. **Dirty-flagged puzzle layer caching + cached laser simulation (`PuzzleObjectRenderer` + `GameScene`):** Move static/state-driven puzzle geometry (`Doors`, `Switches`, `PressurePlates`, `DestructibleWalls`, `CollapsingFloors`, `MovableBlocks`, `LaserEmitters`, `LaserMirrors`, `LaserReceivers`, `Exit` frames) to a state-cached `Graphics` layer rebuilt only when moves/states/cellSize change, leaving only continuously animated elements (rotating saw teeth, portal swirls, active beams, timelock hand, pulsing glows) in the per-frame pass, and stop per-frame `Text.setFontSize`/`setColor`/`setText` calls when text values have not changed.
2. **Stationary Character Geometry Cache (`CharacterAnimator`):** Redraw stickman `Graphics` geometry only when walking (`walkPhase` moving), facing direction changes, or `cellSize` changes; drive idle float purely via GPU container/graphic `y` transform.
3. **Adaptive Quality Tier Manager (`PerformanceMonitor` -> `HIGH` / `BALANCED` / `PERFORMANCE`):** Measure actual frame durations cleanly (conservative hysteresis, zero twitching), scaling decorative particle/ambient densities and optional backdrop blur/waves without ever touching gameplay logic, hazard telegraphs, exits, checkpoints, or desktop `HIGH` fidelity.
4. **`BackdropRenderer` Layout-Cache + Gradient/String Caching:** Cache `getGameViewportRect` on resize/orientation/scroll-free ResizeObserver instead of querying DOM every frame, skip completely covered repaints when `'game' && !vp.hasSurround`, cache/reuse static base gradients cleanly, and eliminate duplicate `MenuScene` particle overdraw when `#backdrop-canvas` is active.
5. **Web Audio Hygiene & Zero Timer Leaks:** Fix `SoundEffects.trackVoice()` double-decrement bug (`called` guard), track `synthesizePianoNote()` cleanup timer in `timerIds`, and guard `AtmosphericMusic` timers cleanly on stop/background.
6. **Non-Blocking Boot & Bundle Optimization:** Avoid blocking `initializeGame()` on `pokiBridge.init()` network timeout, remove unused/redundant boot fade delay, and optimize Vite build output / lazy-loading of heavy non-initial scenes (`EndingScene`, `CinematicIntroScene`, `ObjectGuideModal`).
