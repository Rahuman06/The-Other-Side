# THE OTHER SIDE — Memory & Leak Audit Report

**Scope:** Scene lifecycles, DOM/window/ResizeObserver listeners, GPU `RenderTexture` & generated texture lifecycle, particle arrays, Web Audio nodes/timers, and multi-cycle heap endurance.

---

## 1. Memory & Lifecycle Improvements Implemented

1. **GPU Resource Destruction (`src/scenes/GameScene.ts` & `src/rendering/PuzzleObjectRenderer.ts`):**
   - Destroyed `staticGridRT`, `statePuzzleRT`, scratch `staticGridGraphics`, `statePuzzleGraphics`, and `PuzzleObjectRenderer` cached `sawSprites` (`resetCache()`) inside `GameScene.shutdown()`.
   - Removed unused `char_real` and `char_shadow` startup texture generation from `PreloadScene`.
2. **Audio Timer & Node Cleanup (`src/audio/AtmosphericMusic.ts` & `src/audio/SoundEffects.ts`):**
   - Registered `synthesizePianoNote()`'s 3.5-second `pianoFilter.disconnect()` timer inside `this.timerIds` and removed executed timer IDs immediately so `timerIds` stays bounded during long sessions.
   - Attached `osc.onended` removal handlers to `triggerLevelCompleteBloom()` and `triggerEndingClimax()` chord nodes so finished nodes leave `this.activeNodes` promptly.
   - Cached explosion white-noise `AudioBuffer` objects in a `WeakMap<AudioContext, AudioBuffer>` rather than allocating fresh buffers on every explosion.
   - Fixed `SoundEffects.trackVoice()` fallback timeout leaks by clearing `fallbackTimer` inside `release()`.
3. **Viewport Resize Listener Hygiene (`src/main.ts` & `src/rendering/BackdropRenderer.ts`):**
   - Fixed uncancelled secondary resize timer (`resizeTimer2`) in `main.ts` and skipped redundant `ResizeObserver` `game.scale.refresh()` invocations when container pixel dimensions are unchanged.
   - Replaced `Viewport` DOM queries inside `requestAnimationFrame` with event-driven `ResizeObserver` + `vpDirty` invalidation in `BackdropRenderer.ts`, and cached `edgeWash` / `auraGrad` gradients.
4. **Zero-Allocation Hot Pools (`src/rendering/VisualEffectsManager.ts` & `src/rendering/CharacterAnimator.ts`):**
   - Converted `Array.splice(i, 1)` removals inside per-frame particle, shockwave, and shard loops to O(1) swap-pop, and bounded active particle counts via `PerformanceMonitor` (`96 -> 48 -> 24`).

---

## 2. Measured Heap & Endurance Results

*(Collected via Chrome DevTools Protocol `HeapProfiler.collectGarbage` + `Performance.getMetrics` (`JSHeapUsedSize`) in headless Edge.)*

| Snapshot | Baseline Heap | Optimized Heap | Change |
| --- | --- | --- | --- |
| Desktop `1440×900` Main Menu | `18.42 MB` | **`8.97 MB`** | **`-51.3%`** |
| Desktop `1440×900` Level 16 | `24.14 MB` | **`7.63 MB`** | **`-68.4%`** |
| Desktop `1440×900` Level 20 | `12.95 MB` | **`9.18 MB`** | **`-29.1%`** |
| Emulated Mobile `844×390` Level 20 | `11.80 MB` | **`9.20 MB`** | **`-22.0%`** |
| Level 20 6-Cycle Hint/Modal/Restart Endurance (`4×` CPU) | `6.94 -> 8.04 MB` (`+1.10 MB`) | `6.90 -> 8.13 MB` (`+1.23 MB`) | Stable (~8.1 MB ceiling; bounded) |

Zero unbounded listener accumulation or detached DOM modal growth observed across `ObjectGuideModal` (tab switching QA) and `release-qa.spec.ts`.
