# COMPLETE PROJECT AUDIT — THE OTHER SIDE

**Audit Date:** 2026-11-30  
**Git Branch:** `qa/mobile-objectguide-polish` (branched from stabilized commit `0a3eed3`)  
**Workspace:** `D:\The other side`  
**Live Deployment:** `https://rahuman06.github.io/The-Other-Side/`  

---

## 1. PROJECT STACK & ARCHITECTURE

- **Core Engine:** Phaser `^3.88.2` + TypeScript `^5.7.3` + Vite `^6.1.0`
- **Logical Canvas & Scaling (`src/core/config.ts`):** `Phaser.AUTO` (WebGL with Canvas fallback), `1280×720` (`16:9`) logical resolution, `Phaser.Scale.FIT`, `Phaser.Scale.CENTER_BOTH`, `antialias: true`, `transparent: true`, `desynchronized: true`, `noAudio: true` (Web Audio managed independently via `AudioManager` / `AudioContextManager`).
- **Background Surround Engine (`src/rendering/BackdropRenderer.ts`):** Full-viewport `100vw × 100vh` Canvas 2D engine behind `#game-container` driving Real World (`#FFFFFF`, caustic rays, dust/orbs) and Shadow World (`#101010`, cyan nebula, sparks, constellation nodes) in `menu` and `game` surround modes.
- **Scenes Lifecycle (`src/scenes/` & `src/rendering/`):**
  - `BootScene` -> `PreloadScene` (with retry UI on failure & `?level=N` deep-link support) -> `CinematicIntroScene` -> `MenuScene` (Main Menu, Level Selection 1–20, Object Guide, Settings, Reset Confirmation) -> `GameScene` -> `EndingScene`.
- **Puzzle & Core Engine (`src/engine/`, `src/puzzles/`, `src/levels/`):**
  - 20 handcrafted levels across 5 chapters (`THE BEGINNING`, `THE CONNECTION`, `THE SEPARATION`, `THE REFLECTION`, `THE TRUTH`), verified solvable via BFS `LevelSolver`.
  - Pure deterministic `TurnEngine`, `MovementEngine`, `CollisionEngine`, `InversionEngine`, `SurpriseEventManager`, `CheckpointSnapshot`, and `PuzzleManager`.
- **Audio & Storage & SDK:**
  - `AudioContextManager` + `AtmosphericMusic` + `SoundEffects` (`0.85` default master/music/sfx volume, DynamicsCompressorNode limiter).
  - `StorageManager` (`the_other_side_save_v1`, 3 global free hint credits `INITIAL_FREE_HINT_CREDITS = 3`, memory fallback when `localStorage` is restricted/incognito).
  - `PokiIntegration` (`window.PokiSDK` v2 adapter with `1500ms` init race guard, `commercialBreak`, `rewardedBreak`, `--mode poki` injecting official Poki SDK tag into `dist-poki/index.html`).
  - Auto-generated versioned offline service worker (`sw.js`) built cleanly in `vite.config.ts`.

---

## 2. BASELINE CHECKS & REGRESSION FINDINGS ON `0a3eed3`

| Check | Result | Observed Details |
|---|---|---|
| `npm run typecheck` | **PASSED** | `tsc --noEmit` exited `0` |
| `npm run lint` | **PASSED** | `eslint` exited `0` (`0` errors, `16` pre-existing `@typescript-eslint/no-explicit-any` warnings in `InversionEngine.ts`, `main.ts`, `FinalProductionUI.test.ts`, `ModalIsolationAndButtons.test.ts`) |
| `npm run validate:levels` | **PASSED** | All `20 / 20` handcrafted levels valid and BFS-solved |
| `npm test` (Vitest) | **PASSED** | `40` test files passed, `289` tests passed |
| `npm run build` | **PASSED** | Built `dist/sw.js` (`2.09 kB`), `dist/index.html` (`8.13 kB`), `dist/assets/index-*.js` (`372.13 kB`), `dist/assets/phaser-*.js` (`1,481.77 kB`) |
| `npx playwright test` (8 parallel workers) | **FAILED (5/37)** | Under 8-worker WebGL starvation: `exit-and-network.spec.ts:11`, `level16.spec.ts:4`, `level19.spec.ts:4`, `level20.spec.ts:4` timed out (`30000ms`); `rewarded-hints.spec.ts:62` failed at `revealedTier` (`null` vs `1`) after double-click exceeded `180ms` debounce |
| `npx playwright test` (the 5 specs re-run at `--workers=1`) | **PASSED (9/9)** | Confirms functional puzzle logic works sequentially, while exposing real CPU contention & `HintModal` double-tap debounce vulnerability on slower frames |

---

## 3. BASELINE PERFORMANCE MEASUREMENTS (LEVEL 19 HEAVY DYNAMIC SCENE)

Measured on Microsoft Edge headless (`--channel=msedge`) against `vite preview`:

| Viewport Profile | CPU Throttle | DPR | Backdrop Canvas | FPS | Avg Frame (ms) | p95 Frame (ms) | Max Frame (ms) | Long Tasks (>50ms) | Used JS Heap |
|---|---|---|---|---:|---:|---:|---:|---:|---:|
| `360x800` (Mobile Portrait) | 1x | 2 | `540x1200` | 87.7 | 11.41 | 14.0 | 14.1 | 0 | 24.61 MB |
| `844x390` (Mobile Landscape) | 1x | 2 | `1266x585` | 80.0 | 12.51 | 20.8 | 21.0 | 0 | 28.59 MB |
| `844x390` (Mid/Low Mobile Sim) | **4x** | 2 | `1266x585` | **19.7** | **50.86** | **55.8** | **111.1** | **11** (max `110.0ms`) | 17.30 MB |
| `1024x768` (Tablet) | 1x | 2 | `1536x1152` | — | — | — | — | — | 50.75 MB total |
| `1366x768` (Laptop) | 1x | 1 | `1366x768` | 92.8 | 10.78 | 14.0 | 15.3 | 0 | 22.78 MB |
| `1920x1080` (Desktop) | 1x | 1 | `1920x1080` | 92.4 | 10.82 | 14.0 | 14.1 | 0 | 23.41 MB |

> [!WARNING]
> **Critical Mobile Bottleneck Confirmed:** Under `4x` CPU throttling on `844x390`, Level 19 drops to **19.7 FPS (`50.86 ms/frame`, `11` long tasks)**. Contributing bottlenecks directly observed in code:
> 1. `BackdropRenderer.ts` creates fresh `createLinearGradient`/`createRadialGradient` objects and formatted `rgba(...)` strings every frame on a `1.5x` hi-DPI full-viewport 2D canvas behind WebGL even during active gameplay (`'game'` mode), plus uses `clip('evenodd')`.
> 2. `index.html` `.mobile-btn` uses `backdrop-filter: blur(8px)` over 4 fixed D-pad buttons, forcing continuous mobile GPU readback + blur compositing over both canvases.
> 3. `PuzzleObjectRenderer.renderLaserBeams()` invokes `session.puzzleManager.simulateLasers(...)` unconditionally on every single animation frame even when no actor, mirror, door, emitter, destructible wall, or movable block changed state.
> 4. `GameScene.update()` continues full VFX, animator, and 17-layer dynamic graphics clearing/redraws even when `turnEngine.state === 'PAUSED'` or modals cover the game.

---

## 4. COMPLETE INVENTORY OF BUGS & GAPS TO RESOLVE

### A. Object Guide Asset & Completeness Bugs (`src/ui/ObjectGuideModal.ts`)
1. **Missing Gameplay Objects Used Across Levels 1–20:**
   - **Magnetic Fields** (`magneticFields` in `levelsData.ts` / rendered in `PuzzleObjectRenderer.renderMagneticFields`) — completely absent from `ALL_GUIDE_OBJECTS`.
   - **Static Spike Hazards** (`hazards` in `levelsData.ts` / rendered in `GameScene.renderStaticGrids` as bordered `X` tiles) — completely absent from `ALL_GUIDE_OBJECTS`.
   - **Solid Walls** (`realWalls` / `shadowWalls` in `levelsData.ts` / rendered in `GameScene.renderStaticGrids` with inner masonry bevel) — completely absent from `ALL_GUIDE_OBJECTS`.
2. **Divergent / Inaccurate Artwork (`renderExactAsset` vs Live Gameplay):**
   - `characters`: Manually draws simplified stickmen instead of invoking `CharacterAnimator.renderProceduralStickman(...)` (missing capsule joint caps, exact torso/limb geometry, sclera eye offset, and Shadow World cyan aura).
   - `exit`: Missing the bold centered **`EXIT`** label rendered in gameplay (`PuzzleObjectRenderer.renderExit`) and omits locked `X` indicator in locked multi-state view.
   - `bomb`: Missing the centered bold numeric countdown label (`3` / `2`) and uses mismatched fuse/rim geometry compared to `PuzzleObjectRenderer.renderBombs`.
   - `laser_emitter`: Uses hardcoded pixel offsets (`-8`, `+10`) rather than scaling cleanly like `PuzzleObjectRenderer.renderLaserEmitters`.
   - `time_lock`: Lacks multi-state toggle (`Idle` static clock hands vs `Active` translucent cyan freeze dome + sweep hand) present in `PuzzleObjectRenderer.renderTimeLocks`.
   - `laser_mirror`, `portal`, `collapsing_floor`, `pressure_plate`, `door`, `switch`, `movable_block`, `checkpoint`: Duplicated standalone drawing routines in `ObjectGuideModal.ts` risk visual drift and must share the exact live rendering helpers from `PuzzleObjectRenderer`.

### B. UI / Button / Touch & Modal Defects
1. **Mobile HUD Footer Text Overlap (Confirmed in Screenshots `audit-baseline-mobile-portrait-360x800.png` & `audit-baseline-mobile-landscape-844x390.png`):**
   - When `MobileControlsOverlay` is visible on touch/mobile viewports, `ControlsGuide` (`WASD / ARROWS : MOVE  •  R : RESTART` & `H : HINT  •  P : PAUSE  •  ONE MIND`) remains visible behind `#btn-mobile-left`/`#btn-mobile-right`/`#btn-mobile-down`, causing visible button-over-text overlap in landscape mobile and irrelevant keyboard prompts in portrait mobile.
2. **HintModal Rapid Double-Tap Collapse Under Slow Frames (`src/ui/HintModal.ts`):**
   - `180ms` action debounce allows slower devices or fast double-taps on `USE FREE HINT` to immediately trigger `HIDE HINT` on the second tap right after unlocking.
3. **Header Long-Title Safety Check (`src/ui/Header.ts`):**
   - `Level 18` objective (`OBJECTIVE: REACH BOTH EXITS SIMULTANEOUSLY`) currently ends cleanly at `x=616` (`24px` left of `halfW=640`), starting at `x=326`; all levels 1–20 must be verified so level names/objectives never touch `THE OTHER` logo on the left or center divider.
4. **Menu / Scene Listener & Complete Button Exhaustive Verification:**
   - Every clickable interactive element (`Play`, `Continue`, `Level Selection`, `1..20` cards, `Object Guide` tabs/prev/next/close, `Settings` mute/sliders/reduced-motion/reset/confirm/cancel/close, `Prologue`, `Skip Intro`, `Header` Hint/Restart/Pause, `PauseModal` 6 buttons, `WinModal` 5 buttons, `HintModal` tier 1–3 + close, `EndingScene` buttons, `MobileControlsOverlay` 4 directional touch buttons) will be explicitly tested after fixes.
