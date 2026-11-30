# THE OTHER SIDE — Memory & Leak Audit Report

**Scope:** Scene lifecycles, DOM/window/ResizeObserver listeners, GPU `RenderTexture` & generated texture lifecycle, particle arrays, Web Audio nodes/timers, and multi-cycle heap endurance.

---

## 1. Memory & Lifecycle Improvements Implemented
- **GPU Resource Cleanup (`GameScene.ts`, `PuzzleObjectRenderer.ts`):** Destroyed `staticGridRT`, `statePuzzleRT`, scratch `staticGridGraphics`, `statePuzzleGraphics`, and cached `sawSprites` inside `GameScene.shutdown()`. Removed unused `char_real` / `char_shadow` texture generation at boot.
- **Audio Timer & Node Hygiene (`AtmosphericMusic.ts`, `SoundEffects.ts`):** Tracked `synthesizePianoNote()` filter cleanup timers inside `timerIds` with self-removal on completion, added `onended` node cleanup on bloom/climax chords, cached explosion white-noise `AudioBuffer` per `AudioContext` (`WeakMap`), and cleared `trackVoice()` fallback timers cleanly in `release()`.
- **Viewport Listener & Hot-Pool Stability (`main.ts`, `BackdropRenderer.ts`, `VisualEffectsManager.ts`, `CharacterAnimator.ts`):** Cleared secondary resize timers cleanly, replaced per-frame `getBoundingClientRect()` DOM queries with `ResizeObserver` caching, cached static backdrop gradient buffers, and converted array `.splice` removals in hot particle/shard/shockwave loops to O(1) swap-pop.

---

## 2. Measured Heap & Endurance Results

*(Collected via Chrome DevTools Protocol `HeapProfiler.collectGarbage` + `Performance.getMetrics` (`JSHeapUsedSize`) in headless Edge.)*

| Snapshot | Baseline Heap | Final Optimized Heap | Change |
| --- | --- | --- | --- |
| Desktop `1440×900` Main Menu | `18.42 MB` | **`7.06 MB`** | **`-61.7%`** |
| Desktop `1440×900` Level 16 | `24.14 MB` | **`9.63 MB`** | **`-60.1%`** |
| Desktop `1440×900` Level 20 | `12.95 MB` | **`11.17 MB`** | **`-13.7%`** |
| Emulated Mobile `844×390` Level 20 | `11.80 MB` | **`11.01 MB`** | **`-6.7%`** |
| Level 20 6-Cycle Restart/Modal Endurance (`4×` CPU) | `6.94 -> 8.04 MB` (`+1.10 MB`) | `6.92 -> 8.12 MB` (`+1.20 MB`) | Bounded ceiling (~8.1 MB) |
