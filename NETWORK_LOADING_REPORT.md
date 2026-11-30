# THE OTHER SIDE — Network & Loading Optimization Report

**Scope:** Initial boot waterfall, Service Worker caching (`sw.js`), Poki SDK CDN integration, `PreloadScene`, and Vite bundle output.

---

## 1. Optimizations Implemented

1. **Concurrent Non-Blocking `pokiBridge.init()` (`src/main.ts`, `src/poki/PokiIntegration.ts`):**
   - Starts `pokiBridge.init()` concurrently while booting Phaser immediately instead of blocking first paint behind CDN resolution. Added `syncBufferedLifecycleEvents()` in `PokiIntegration.ts` so `gameLoadingStart()`, `gameLoadingFinished()`, and `gameplayStart()` replay in exact lifecycle order once `PokiSDK.init()` resolves.
2. **Removed Unused Startup Texture Allocation & Boot Transition Stall (`src/scenes/PreloadScene.ts`):**
   - Removed unused `createGeometricCharacters()` calls (`char_real` / `char_shadow`) and removed the redundant `fadeOut` / `delayedCall` transition wait in `PreloadScene.create()`.
3. **Poki CDN DNS/TLS Warmup (`vite.config.ts`):**
   - Injected `<link rel="preconnect" href="https://game-cdn.poki.com" crossorigin />` ahead of the Poki SDK script in `--mode poki`.
4. **Custom Deterministic Service Worker (`vite.config.ts`):**
   - Deterministic FNV-1a asset-hash `sw.js` (`cache-first` for immutable hashed JS chunks, `network-first` with offline fallback for HTML navigation).

---

## 2. Bundle Footprint (`dist/` vs `dist-poki/`)

| Output | Raw Total | Gzip Total | Entry JS (Raw / Gzip) | Phaser Chunk (Raw / Gzip) | `index.html` (Raw / Gzip) | `sw.js` (Raw / Gzip) |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline `dist/` | `1,817.65 KB` | `418.77 KB` | `360.67 KB` / `83.81 KB` | `1,447.04 KB` / `331.87 KB` | `7.90 KB` / — | `2.04 KB` / — |
| Final `dist/` | `1,834.67 KB` | `422.80 KB` | `377.70 KB` / `87.83 KB` | `1,447.04 KB` / `331.87 KB` | `7.89 KB` / `2.27 KB` | `2.04 KB` / `0.83 KB` |
| Final `dist-poki/` | `1,834.81 KB` | `422.85 KB` | `377.70 KB` / `87.83 KB` | `1,447.04 KB` / `331.87 KB` | `8.03 KB` / `2.32 KB` | `2.04 KB` / `0.82 KB` |

---

## 3. Measured Loading Latencies

| Metric | Baseline | Final Optimized | Change |
| --- | --- | --- | --- |
| Desktop Cold Boot (`1440×900`, unthrottled) | `1,140.7 ms` | **`892.2 ms`** | **`-248.5 ms` (`-21.8%`)** |
| Mobile Cold Boot (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `4,076.9 ms` | **`3,979.0 ms`** | `-97.9 ms` (`-2.4%`) |
| Mobile Warm SW Reload (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `960.4 ms` | **`743.0 ms`** | **`-217.4 ms` (`-22.6%`)** |
