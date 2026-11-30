# THE OTHER SIDE — Network & Loading Optimization Report

**Scope:** Initial boot waterfall, Service Worker caching (`sw.js`), Poki SDK CDN integration, `PreloadScene`, and Vite bundle output.

---

## 1. Optimizations Implemented

1. **Concurrent Non-Blocking `pokiBridge.init()` (`src/main.ts`, `src/poki/PokiIntegration.ts`):**
   - **Before:** `main.ts` executed `await pokiBridge.init()` synchronously *before* instantiating `Phaser.Game`, blocking initial engine startup by up to `1,500 ms` on slow/throttled connections to `game-cdn.poki.com`.
   - **After:** Starts `pokiBridge.init()` concurrently while booting Phaser immediately. Added `syncBufferedLifecycleEvents()` in `PokiIntegration.ts` so if `gameLoadingStart()`, `gameLoadingFinished()`, or `gameplayStart()` fire before `PokiSDK.init()` resolves, those SDK calls replay in exact lifecycle order upon completion (`init` -> `gameLoadingStart` -> `gameLoadingFinished` -> `gameplayStart`).
2. **Removed Unused Startup Texture Allocation & Boot Transition Stall (`src/scenes/PreloadScene.ts`):**
   - Removed unused `createGeometricCharacters()` calls (`char_real` / `char_shadow`, unused because stickman avatars are rendered procedurally via `CharacterAnimator`).
   - Removed the redundant `fadeOut` / `delayedCall` transition wait in `PreloadScene.create()` (downstream scenes fade in directly from black), eliminating both a startup timer and a scene-restart timing race.
3. **Poki CDN DNS/TLS Warmup (`vite.config.ts`):**
   - Injected `<link rel="preconnect" href="https://game-cdn.poki.com" crossorigin />` ahead of `<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>` in `--mode poki` HTML transforms.
4. **Custom Deterministic Service Worker (`vite.config.ts`):**
   - Retained the zero-dependency versioned `sw.js` cache key generated from FNV-1a asset hash (`cache-first` for hashed JS chunks, `network-first` with offline fallback for HTML navigation).
   - Deliberately kept `CinematicIntroScene` and `EndingScene` in the single `86.9 KB` gzip app chunk rather than splitting additional runtime fetches, avoiding async scene-transition stalls on flaky 3G networks.

---

## 2. Bundle Footprint (`dist/` vs `dist-poki/`)

| Output | Raw Total | Gzip Total | Entry JS (Raw / Gzip) | Phaser Chunk (Raw / Gzip) | `index.html` (Raw / Gzip) | `sw.js` (Raw / Gzip) |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline `dist/` | `1,817.65 KB` | `418.77 KB` | `360.67 KB` / `83.81 KB` | `1,447.04 KB` / `331.87 KB` | `7.90 KB` / — | `2.04 KB` / — |
| Final `dist/` | `1,829.93 KB` | `421.87 KB` | `372.96 KB` / `86.90 KB` | `1,447.04 KB` / `331.87 KB` | `7.90 KB` / `2.27 KB` | `2.04 KB` / `0.82 KB` |
| Final `dist-poki/` | `1,830.08 KB` | `421.92 KB` | `372.96 KB` / `86.90 KB` | `1,447.04 KB` / `331.87 KB` | `8.04 KB` / `2.32 KB` | `2.04 KB` / `0.82 KB` |

*(Gzip delta `+3.1 KB` reflects `PerformanceMonitor` adaptive quality logic and `RenderTexture`/saw-sprite caching; cold/warm load latencies both improved.)*

---

## 3. Measured Loading Latencies

| Metric | Baseline | Optimized | Change |
| --- | --- | --- | --- |
| Desktop Cold Boot (`1440×900`, unthrottled) | `1,140.7 ms` | **`915.9 ms`** | **`-224.8 ms` (`-19.7%`)** |
| Mobile Cold Boot (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `4,076.9 ms` | **`4,009.3 ms`** | `-67.6 ms` (`-1.7%`) |
| Mobile Warm SW Reload (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `960.4 ms` | **`742.5 ms`** | **`-217.9 ms` (`-22.7%`)** |

Verified end-to-end offline Service Worker gameplay (`tests/browser/exit-and-network.spec.ts`) and `PreloadScene` retry flow on failed asset load.
