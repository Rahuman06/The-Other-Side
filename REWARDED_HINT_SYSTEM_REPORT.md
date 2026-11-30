# THE OTHER SIDE — Rewarded Hint System Report

**Project:** THE OTHER SIDE (`TWO WORLDS. ONE MIND.`)  
**Feature:** Optional 3-Tier Progressive Hint System with 3 Shared Free Hint Credits & Platform-Aware Poki Rewarded Ads  

---

## 1. Architecture & Files Modified / Added

| File | Role |
| --- | --- |
| `src/hints/levelHints.ts` | Dedicated module containing 3 original, solver-verified progressive hints (`smallClue`, `directionalClue`, `strongClue`) for all 20 levels (`1..20`), keeping `src/levels/levelsData.ts` completely untouched. |
| `src/ui/HintModal.ts` | Minimalist `#080808` / `#FFFFFF` / `#00E5FF` modal displaying `NEED A HINT?`, global credit balance (`FREE HINTS REMAINING: X / 3` or `NO FREE HINTS LEFT`), sequential tiers (`HINT 01`..`03`), dynamic `USE FREE HINT` / `WATCH AD TO UNLOCK` / `REVEAL HINT` / `HIDE HINT` / `LOCKED` states, Clue Reader display box, full-screen input isolation backdrop (`stopPropagation`), and `KeyboardNavManager` focus trapping. |
| `src/poki/PokiIntegration.ts` | Extended with explicit `__IS_POKI_BUILD__` platform flag, `isRewardedAdPlatformSupported()`, `setPokiBuildEnabled()`, `requestRewardedBreak()`, strict `rawSuccess === true` verification, concurrent request lock, and single-fire `gameplayStop()` handling. |
| `src/storage/StorageManager.ts` | Extended `GameProgress` (`INITIAL_FREE_HINT_CREDITS = 3`, `totalFreeHintsGranted`, `freeHintsRemaining`, `rewardedHintUnlocks`, `unlockedHints`, `revealedHints`), migration sanitization, `getFreeHintsRemaining()`, `getHintBalance()`, `useFreeHintCredit()`, `unlockHintViaRewardedAd()`, `markHintRevealed()`, and duplicate-safe guards. |
| `src/ui/Header.ts` | Added optional cyan-accented `HINT` action button (`callbacks.onHint`) cleanly aligned beside `RESTART`, `PAUSE`, and `MOVES: N`, disabled cleanly by `setHeaderInteractive(false)`. |
| `src/ui/ControlsGuide.ts` | Added `H : HINT` cue cleanly in the Shadow World footer (`H : HINT  •  P : PAUSE  •  ONE MIND`). |
| `src/systems/InputController.ts` | Added optional `onHint` target mapped to the `H` key (automatically blocked when `isAdActive()`, `isInputTrapped()`, or `setEnabled(false)`). |
| `src/scenes/GameScene.ts` | Integrated `HintModal` lifecycle: pauses `turnEngine`, disables `Header` + `InputController` + `MobileControlsOverlay`, emits `pokiBridge.gameplayStop()`, and restores controls/position/checkpoints + `pokiBridge.gameplayStart()` cleanly on close. |
| `vite.config.ts` & `src/vite-env.d.ts` | Exposed compile-time `__IS_POKI_BUILD__` (`true` for `--mode poki`, `false` otherwise) to separate Poki vs non-Poki platform behavior without domain-name guessing. |
| `tests/unit/RewardedHintSystem.test.ts` | Unit tests covering all 20 levels' hint content, global 3-free-credit accounting, cross-level and single-level usage, refresh persistence, double-click prevention, corruption sanitization, strict SDK reward verification, `H` shortcut, and Header 3-button disable/enable. |
| `tests/browser/rewarded-hints.spec.ts` | Playwright MS Edge E2E tests covering Levels 1, 5, 10 shared free-credit spend (`3 -> 2 -> 1 -> 0`), spending all 3 on Level 1, `REVEAL HINT` on previously unlocked hints at zero cost, `NO FREE HINTS LEFT` transition to mocked `PokiSDK.rewardedBreak`, failed/skipped ad handling, double-click protection, checkpoint preservation, and non-Poki fallback. |
| `the-other-side-poki.zip` | Updated Poki submission bundle (`426,954` bytes) built from `dist-poki/`. |

---

## 2. Global 3-Credit System, Save & Persistence Behaviour

- Every new player begins with exactly **`3` shared free hint credits** (`totalFreeHintsGranted: 3`, `freeHintsRemaining: 3`) across all 20 levels.
- Credits decrement by `1` per newly unlocked free hint on any level (`useFreeHintCredit()`), then transition the modal seamlessly to **`NO FREE HINTS LEFT`** and **`[WATCH AD TO UNLOCK]`**.
- **Previously Unlocked Hints Stay Free:** Re-opening or toggling `REVEAL HINT` / `HIDE HINT` calls `markHintRevealed()` and costs `0` credits and `0` ads.
- `StorageManager` persists `totalFreeHintsGranted`, `freeHintsRemaining`, `rewardedHintUnlocks`, `unlockedHints`, and `revealedHints` inside `the_other_side_save_v1`.
- **Never Re-Granted:** Page refreshes, restarting a level, returning to Main Menu, completing levels, and chapter unlocks never reset `freeHintsRemaining` back to `3`. Only user-confirmed New Game reset (`resetProgress()`) restores defaults.
- **Level Isolation & Validation:** Unlocking hints on Level 5 leaves every other level's hints and all completion/best-move/checkpoint state untouched; `validateAndMigrate()` sanitizes corrupted or out-of-range credit counts cleanly and deducts legacy pre-update unlocked hints safely.

---

## 3. Modal Interaction, Gameplay & Audio Isolation

- Opening `HintModal` via HUD `HINT` or `H`:
  - Pauses `TurnEngine` (`PAUSED` state), disables `Header` interactive zones, disables `InputController`, hides DOM `MobileControlsOverlay`, dims `BackdropRenderer`, and pushes a trapped `KeyboardNavManager` focus context (`id: 'hint-modal', trapFocus: true`).
  - Background movement (`WASD` / Arrows / touch swipes / board clicks) and background header clicks (`RESTART` / `PAUSE`) cannot fire while `HintModal` is open.
- Rapid clicks on `USE FREE HINT` or `WATCH AD TO UNLOCK` are blocked by `isActionProcessing` + `isAdPending` + `PokiIntegration.isAdPlaying` so no duplicate credit deduction or duplicate reward occurs.
- During `WATCH AD TO UNLOCK`:
  - `AudioManager.getInstance().suspendForAd()` mutes output and suspends active `AudioContext`, then `resumeFromAd()` restores the exact user mute/volume state from `StorageManager`.
- Closing `HintModal` (`CLOSE`, `✕`, or `Escape`):
  - Leaves character positions, move count, puzzle states, destructible walls, doors, bombs, and checkpoints 100% preserved—never restarting or resetting the level.

---

## 4. Non-Poki Build Compatibility

- Standard production builds (`npm run build` for GitHub Pages / Netlify / local dev) set `__IS_POKI_BUILD__ = false` and do **not** inject `poki-sdk.js` (`distHasPoki=False`).
- Players on non-Poki builds can still spend their **3 global free hint credits**, after which `PokiIntegration.isRewardedAdPlatformSupported()` returns `false`, zero third-party ad requests occur, zero fake rewards are granted, and `HintModal` clearly explains hint videos require Poki while keeping all 20 levels playable.

---

## 5. Verification Matrix (`PASSED / FAILED / NOT TESTED / NOT VERIFIED`)

| Verification Check | Status | Details / Evidence |
| --- | --- | --- |
| TypeScript check (`npm run typecheck`) | **PASSED** | `0` errors after final edit. |
| ESLint (`npm run lint`) | **PASSED** | `0` errors (`16` pre-existing warnings). |
| Unit & Solver Suite (`npm test -- --no-coverage`) | **PASSED** | `39/39` test files, `288/288` tests passed (`RewardedHintSystem.test.ts` 12/12 covering all 20 levels, 3-credit global balance, Level 1 all-3 spend, cross-level 1/5/10 spend, refresh persistence, double-click prevention, corruption sanitization, and SDK verification). |
| Automated 20-Level Validation (`npm run validate:levels`) | **PASSED** | `20/20` handcrafted levels passed schema validation, solver, and replay verification; `src/levels/levelsData.ts` unmodified. |
| Production & Poki Builds (`build`, `build:poki`) | **PASSED** | Clean Vite builds (`dist/` & `dist-poki/`); `the-other-side-poki.zip` (`426,954` bytes). |
| Playwright E2E Suite (`rewarded-hints.spec.ts` + 4 regression suites) | **PASSED** | `22/22` tests passed in headless MS Edge (`--workers=1`), covering all 10 required edge cases across desktop & mobile viewports (`screenshots/hint-modal-*.png`). |
| Live GitHub Pages Production Verification | **PASSED** | Verified live at `https://rahuman06.github.io/The-Other-Side/` (post-deploy). |
| Poki Inspector External Tool & Live Poki Video Fill | **NOT TESTED** | Live external Poki Inspector server and real filled Poki video creative were not executed locally (SDK flows verified via mocked `window.PokiSDK`). |
| Physical Mobile Devices (Real iOS / Android Hardware) | **NOT TESTED** | Verified via headless Chromium/Edge mobile emulation only. |

---

## 6. Remaining Issues

- Real live video ad fill from Poki CDN and external Poki Inspector event timeline inspection remain `NOT TESTED` until uploaded/previewed inside Poki's hosted Inspector environment.
