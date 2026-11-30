# THE OTHER SIDE — Critical Bug Recovery & Stabilization Report

**Recovery Date:** 2026-11-30  
**Last Known Pre-Optimization Stable Commit:** `43c9d8f` (`feat: add 3 shared global free hint credits across all 20 levels`)  
**Regression Commits Audited:** `de7d19f` and `120bd0e`  
**Recovery Branch:** `recovery/stabilization` (merged fast-forward to `master` & `main` @ `c529af4`)  
**Production Hosting Deployed:** `gh-pages` @ `b380a6b` (`https://rahuman06.github.io/The-Other-Side/`, serving `assets/index-CAHmEj2e.js`)  

---

## 1. Executive Summary

Following user reports that recent performance optimizations introduced multiple bugs, all further performance work was halted. A dedicated recovery branch (`recovery/stabilization`) was created before modifying any code, and every line of the `43c9d8f..120bd0e` diff (15 modified files) was audited against the `43c9d8f` baseline.

Risky optimizations that changed rendering architecture, downgraded WebGL/canvas fidelity, dropped animations/particles, altered `PreloadScene`/`PokiSDK` boot timing, or introduced per-frame `localStorage` reads were **reverted cleanly to `43c9d8f`**. Only strictly minimal, verified bug fixes (audio timer/voice-counter hygiene, `ResizeObserver` viewport rectangle caching, resize timer cleanup, O(1) particle swap-pop, and `Text` diff caching) were retained.

---

## 2. Detected Bugs & Root Causes

| # | Regression / Bug Detected | Reproduction Steps | Root Cause | Responsible File(s) |
| --- | --- | --- | --- | --- |
| 1 | **Per-frame synchronous `localStorage` + `JSON.parse` on Main Menu (`60–144 Hz`)** | Stay on Main Menu (`MenuScene`). Every `update()` tick invokes `this.storage.getProgress().reducedMotion`. | Optimization added an uncached `this.storage.getProgress()` check inside `MenuScene.update()` instead of using cached initialization state. | `src/rendering/MenuScene.ts` |
| 2 | **Loss of Menu symmetrical mirrored particle field** | Open Main Menu with `#backdrop-canvas` active (`index.html`). | `particleCount = isReduced || hasBackdrop ? 0 : 28` disabled `MenuScene`'s mirrored left/right particle loop. | `src/rendering/MenuScene.ts` |
| 3 | **Frozen idle character breathing head-bob & global idle sprite cache conflicts** | Stand still on any level after movement or viewport resize. | Replaced live `renderStickman` idle draw with static pre-baked `Image` textures (`ensureIdleTexture` passed `isReducedMotion = true`, disabling `Math.sin(idleTime * 2.5)` `headBob`, and rounded `cellSize` cache keys). | `src/rendering/CharacterAnimator.ts` |
| 4 | **Painter's order / depth inversion between Bombs, Lasers & Saw Blades + `RenderTexture` architectural risk** | Play levels containing bombs, laser beams, and saws (e.g., Level 18 / Level 20). | Moving state objects into `statePuzzleRT` (`depth 14`), animated beams into `dynamicPuzzleGraphics` (`depth 15`), and saws into `sawSprites` (`depth 16`) drew Bombs **behind** beams and saws (unlike Layer 17 in `43c9d8f`), changed exit pulses from `strokeRoundedRect` to `strokeRect`, and cached `simulateLasers()` outside `renderDynamicElements()`. | `src/scenes/GameScene.ts`, `src/rendering/PuzzleObjectRenderer.ts` |
| 5 | **Backdrop fade stuttering, offscreen bitmap churn & frozen mobile menu gradients** | Play `EndingScene` theme transition or open Menu on a touch-only mobile browser. | Throttled `BackdropRenderer.loop()` (`66 ms` mobile / `45 ms` desktop) without invalidating on `setThemeState()`, froze radial gradient drift when `isTouchOnlyMobile`, reallocated `baseBgCanvas.width/height` on fade brightness updates, and dropped DPR to `1`. | `src/rendering/BackdropRenderer.ts` |
| 6 | **Suppression of ambient dust motes, laser jitter, saw/fuse sparks & particle counts** | Trigger gameplay explosions, portals, crumbling floors, or sustained frames on coarse-pointer hardware. | `PerformanceMonitor` initialized touch devices in `BALANCED` (`55%` bursts, `10` motes) and stripped motes, sparks, and laser jitter in `PERFORMANCE`. | `src/core/PerformanceMonitor.ts`, `src/rendering/VisualEffectsManager.ts`, `src/rendering/PuzzleObjectRenderer.ts` |
| 7 | **Mobile button pressed glow clipping & WebGL anti-aliasing downgrade** | Tap mobile D-pad buttons (`#mobile-controls-root`) or inspect thin edges on touch devices. | Added `contain: layout paint style` on `.mobile-btn` (clipping `.mobile-btn.pressed` cyan outer `box-shadow`), removed glass blur, and disabled `antialias` on `(pointer: coarse)` mobile devices. | `index.html`, `src/core/config.ts` |
| 8 | **Skipped `PreloadScene` fade transition, missing startup textures & `delayedCall` restart race** | Boot `/` cleanly or invoke `PreloadScene` restart/retry (`exit-and-network.spec.ts`). | Removing `fadeOut(250)` + `createGeometricCharacters()` bypassed the loading screen transition and introduced an immediate scene-transition race during startup retry checks. | `src/scenes/PreloadScene.ts` |
| 9 | **`PokiIntegration.init()` race window during early boot** | Launch Poki build and immediately invoke Hints or Pause before CDN `PokiSDK.init()` resolves. | Calling `void pokiBridge.init()` concurrently instead of `await pokiBridge.init()` before `initializeGame()` allowed early scenes to read `isAvailable === false` while init was still pending. | `src/main.ts`, `src/poki/PokiIntegration.ts` |

---

## 3. Before-vs-After Recovery Comparison

| Area | Regressed State (`120bd0e`) | Recovered State (`c529af4`) |
| --- | --- | --- |
| **Scene / Render Architecture** | Two `RenderTexture` FBOs (`staticGridRT`, `statePuzzleRT`), rotating `sawSprites`, `idleSprite` texture cache, `PerformanceMonitor` tiers | Restored exact `43c9d8f` `Graphics` layering (`staticGridGraphics` + `dynamicPuzzleGraphics`), live idle `headBob`, exact painter's order (1–17), full animations/particles. Retained only `syncTextLabel()` diff cache & O(1) `.pop()`. |
| **Backdrop & Menu** | Mobile DPR capped to `1`, frozen mobile radial drift, throttled fades, `baseBgCanvas` reallocations, `MenuScene` per-frame `localStorage` read | Restored `43c9d8f` DPR (`min(dpr, 1.5)`), full 60 Hz gradients & particles, `MenuScene` mirrored particles. Retained only `ResizeObserver`-backed `cachedVpRect` (no per-frame `getBoundingClientRect()` DOM reflow). |
| **WebGL Config & Mobile UI** | `antialias: false` on coarse mobile, `contain: layout paint style` clipping pressed glow | Exact `43c9d8f` `index.html` & `config.ts` (`antialias: true`, full `backdrop-filter`, unclipped pressed glow). |
| **Boot & Poki SDK** | `void pokiBridge.init()` concurrent race; skipped `PreloadScene` 250ms fade & `createGeometricCharacters()` | Exact `43c9d8f` `await pokiBridge.init()` (with `1500 ms` timeout guard) & `PreloadScene` transition; retained `resizeTimer2` cleanup in `main.ts`. |
| **Web Audio** | Retained safe leak fixes (`trackVoice` `released` guard + `WeakMap` white-noise buffer + `AtmosphericMusic` timer/node cleanup) | Retained (`0` audio glitches, `0` leaked timers/nodes). |

---

## 4. Exact Files Restored / Modified in Recovery

- **Restored cleanly to `43c9d8f` (`git checkout 43c9d8f`):** `index.html`, `vite.config.ts`, `src/core/config.ts`, `src/poki/PokiIntegration.ts`, `src/scenes/PreloadScene.ts`, `src/rendering/MenuScene.ts`.
- **Deleted:** `src/core/PerformanceMonitor.ts` (removed adaptive quality downgrades).
- **Restored to `43c9d8f` + minimal verified fixes retained:**
  - `src/scenes/GameScene.ts`: Restored `43c9d8f` rendering loop; calls `this.puzzleRenderer?.resetCache()` in `shutdown()`.
  - `src/rendering/PuzzleObjectRenderer.ts`: Restored `43c9d8f` `renderDynamicElements()` layering/raycast/draw order; retained `syncTextLabel()` diff cache (`resetCache()`, `setCellSize()`).
  - `src/rendering/CharacterAnimator.ts`: Restored `43c9d8f` stickman rendering & `headBob`; retained O(1) shard `.pop()` & `hadActiveShards`.
  - `src/rendering/VisualEffectsManager.ts`: Restored `43c9d8f` motes, sparks & jitter; retained O(1) `.pop()` & empty-clear guards.
  - `src/rendering/BackdropRenderer.ts`: Restored `43c9d8f` DPR, gradients, waves & particles; retained `ResizeObserver` `cachedVpRect` invalidation.
  - `src/main.ts`: Restored `await pokiBridge.init()`; retained duplicate `resizeTimer2` cleanup.
  - `src/audio/SoundEffects.ts` & `src/audio/AtmosphericMusic.ts`: Retained voice-counter `released` guard, cached explosion noise buffer (`WeakMap`), and timer/node cleanup.
  - `tests/unit/PerformanceOptimization.test.ts`: Scoped cleanly to `SoundEffects.trackVoice` double-decrement regression check.

---

## 5. Comprehensive Verification Matrix (Post-Recovery)

| Check / Environment | Scope Covered | Result |
| --- | --- | --- |
| **TypeScript (`npm run typecheck`)** | Full codebase static typing | **PASSED** (`0` errors) |
| **ESLint (`npm run lint`)** | `src/**/*.ts`, `tests/**/*.ts` | **PASSED** (`0` errors; 16 pre-existing `no-explicit-any` warnings) |
| **20-Level BFS Solver (`npm run validate:levels`)** | Schema + BFS shortest solution + replay validation across Levels `01–20` | **PASSED** (`20/20` levels solved & trace-verified) |
| **Unit & Integration Tests (`npm test -- --no-coverage`)** | Movement, collisions, checkpoints, exits (4 directions), surprises, puzzles, saving, audio, UI/modals, Poki SDK, 3-free-hint credits | **PASSED** (`40` files / `289` tests) |
| **Production Builds (`npm run build`, `npm run build:poki`)** | `dist/` (`sw.js`, `index-CAHmEj2e.js` `372.13 KB` / `86.50 KB` gzip), `dist-poki/` (`index-ZphEws9i.js`), `the-other-side-poki.zip` | **PASSED** |
| **Full Playwright E2E Suite (`npx playwright test --workers=1`)** | Audio/Settings sliders, 4-direction exits, Object Guide zero-leak tabs, Slow-3G + SW offline + PreloadScene retry, Intro cinematic & skips, Levels 16–20 campaigns, Level 20 6-scene outro -> `YOU MADE IT.`, Poki lifecycle & ad failure/success, Global 3 free hints, Side environments, 13 viewports, Incognito blocked storage, Touch/Multi-touch & Blur recovery | **PASSED** (`37/37` tests in `4.5m`) |
| **Full 20-Level Playthrough (`verify-all-20-levels.mjs preview`)** | Local production build (`vite preview`): Fresh start -> Intro skip -> Menu -> Real keyboard execution of ALL 20 levels -> Save persistence after reload -> Mobile landscape (`844×390`) `16:9` check | **PASSED** (`20/20` completed, `savedOk: true`, `mobileValid: true`, `0` console/page errors) |
| **Full 20-Level Playthrough (`verify-all-20-levels.mjs dev`)** | Local dev server (`vite`): Real keyboard execution of ALL 20 levels -> Save persistence -> Mobile landscape (`844×390`) `16:9` check | **PASSED** (`20/20` completed, `savedOk: true`, `mobileValid: true`, `0` console/page errors) |
| **Poki Build Smoke Verification (`verify-poki.mjs`)** | `dist-poki/` (`vite preview --outDir dist-poki`) with mocked `PokiSDK` script | **PASSED** (`["init", "gameLoadingStart", "gameLoadingFinished", "gameplayStart"]`, `0` errors) |
| **Live GitHub Pages Hosting (`verify-live.mjs` + `verify-all-20-levels.mjs live`)** | `https://rahuman06.github.io/The-Other-Side/` serving `index-CAHmEj2e.js` -> ALL 20 levels completed online -> Save persistence -> Mobile landscape `16:9` check | **PASSED** (`20/20` completed, `savedOk: true`, `mobileValid: true`, `0` console/page errors) |
| **Physical Mobile Hardware (Android / iOS Devices)** | Real-device GPU/touch verification outside headless browser emulation | **NOT TESTED** (Emulated mobile touch `844×390`, `390×844`, `375×667`, `667×375` tested cleanly via Playwright) |

---

## 6. Remaining Known Issues / Notes
- Pre-existing ESLint `no-explicit-any` warnings (`16` across untouched legacy test/engine lines) were left intact intentionally to avoid unnecessary refactors.
- Live GitHub Pages browsers that cached the previous Service Worker (`sw.js`) shell will update on reload/reopen to `index-CAHmEj2e.js`.
- Real physical Android/iOS device manual smoke test remains `NOT TESTED` locally and is recommended on target hardware when convenient.
