# THE OTHER SIDE — Rewarded Hint System Report

**Project:** THE OTHER SIDE (`TWO WORLDS. ONE MIND.`)  
**Feature:** Optional 3-Tier Progressive Hint System & Platform-Aware Poki Rewarded Ads  

---

## 1. Architecture & Files Modified / Added

| File | Role |
| --- | --- |
| `src/hints/levelHints.ts` | Dedicated module containing 3 original, solver-verified progressive hints (`smallClue`, `directionalClue`, `strongClue`) for all 20 levels (`1..20`), keeping `src/levels/levelsData.ts` completely untouched. |
| `src/ui/HintModal.ts` | Minimalist `#080808` / `#FFFFFF` / `#00E5FF` modal displaying `NEED A HINT?`, sequential tiers (`HINT 01 — SMALL CLUE`, `HINT 02 — DIRECTIONAL CLUE`, `HINT 03 — STRONG CLUE`), `WATCH AD TO UNLOCK` / `REVEAL HINT` / `HIDE HINT` / `LOCKED` states, Clue Reader display box, full-screen input isolation backdrop (`stopPropagation`), and `KeyboardNavManager` focus trapping. |
| `src/poki/PokiIntegration.ts` | Extended with explicit `__IS_POKI_BUILD__` platform flag, `isRewardedAdPlatformSupported()`, `setPokiBuildEnabled()`, `requestRewardedBreak()`, strict `rawSuccess === true` verification, concurrent request lock, and single-fire `gameplayStop()` handling. |
| `src/storage/StorageManager.ts` | Extended `GameProgress` (`unlockedHints: Record<number, number[]>`), migration sanitization, `getUnlockedHintsForLevel()`, `isHintUnlocked()`, and duplicate-safe `unlockLevelHint()`. |
| `src/ui/Header.ts` | Added optional cyan-accented `HINT` action button (`callbacks.onHint`) cleanly aligned beside `RESTART`, `PAUSE`, and `MOVES: N`, disabled cleanly by `setHeaderInteractive(false)`. |
| `src/ui/ControlsGuide.ts` | Added `H : HINT` cue cleanly in the Shadow World footer (`H : HINT  •  P : PAUSE  •  ONE MIND`). |
| `src/systems/InputController.ts` | Added optional `onHint` target mapped to the `H` key (automatically blocked when `isAdActive()`, `isInputTrapped()`, or `setEnabled(false)`). |
| `src/scenes/GameScene.ts` | Integrated `HintModal` lifecycle: pauses `turnEngine`, disables `Header` + `InputController` + `MobileControlsOverlay`, emits `pokiBridge.gameplayStop()`, and restores controls/position/checkpoints + `pokiBridge.gameplayStart()` cleanly on close. |
| `vite.config.ts` & `src/vite-env.d.ts` | Exposed compile-time `__IS_POKI_BUILD__` (`true` for `--mode poki`, `false` otherwise) to separate Poki vs non-Poki platform behavior without domain-name guessing. |
| `tests/unit/RewardedHintSystem.test.ts` | Unit tests covering all 20 levels' hint content, per-level persistence/isolation, duplicate-unlock guards, strict SDK reward verification, `H` shortcut, and Header 3-button disable/enable. |
| `tests/browser/rewarded-hints.spec.ts` | Playwright MS Edge E2E tests verifying HUD `HINT` button & `H` key open/close, strict modal isolation, sequential Hint 01 -> 02 -> 03 unlocks via mocked `PokiSDK`, failed ad (`false`) handling, double-click lock, checkpoint & move preservation on close, non-Poki fallback, and browser refresh persistence. |
| `the-other-side-poki.zip` | Updated Poki submission bundle (`426,123` bytes) built from `dist-poki/`. |

---

## 2. Save & Persistence Behaviour

- `StorageManager` stores `unlockedHints` inside the existing `the_other_side_save_v1` payload (`Record<number, number[]>` mapping `levelId` -> sorted unique tiers `[1]`, `[1, 2]`, or `[1, 2, 3]`).
- **Level Isolation:** Unlocking hints on Level 7 updates only `unlockedHints[7]`, leaving all other levels (`1..6`, `8..20`), `completedLevels`, `unlockedLevel`, `bestMoves`, and `achievements` unchanged.
- **Duplicate Reward Protection:** `unlockLevelHint(levelId, tier)` returns `{ newlyUnlocked: false }` if that tier is already unlocked.
- **Corrupted / Incognito Fallback:** `validateAndMigrate()` strips non-integer level IDs or invalid tier values safely, and falls back seamlessly to in-memory `Map` storage when `localStorage` throws `SecurityError` or `QuotaExceededError`.

---

## 3. Modal Interaction, Gameplay & Audio Isolation

- Opening `HintModal` via HUD `HINT` or `H`:
  - Pauses `TurnEngine` (`PAUSED` state), disables `Header` interactive zones, disables `InputController`, hides DOM `MobileControlsOverlay`, dims `BackdropRenderer`, and pushes a trapped `KeyboardNavManager` focus context (`id: 'hint-modal', trapFocus: true`).
  - Background movement (`WASD` / Arrows / touch swipes / board clicks) and background header clicks (`RESTART` / `PAUSE`) cannot fire while `HintModal` is open.
- During `WATCH AD TO UNLOCK`:
  - Repeated clicks and closing the modal are blocked while `isAdPending` is true.
  - `AudioManager.getInstance().suspendForAd()` mutes output and suspends active `AudioContext`, then `resumeFromAd()` restores the exact user mute/volume state from `StorageManager`.
- Closing `HintModal` (`CLOSE`, `✕`, or `Escape`):
  - Leaves character positions, move count, puzzle states, destructible walls, doors, bombs, and checkpoints 100% preserved—never restarting or resetting the level.

---

## 4. Non-Poki Build Compatibility

- Standard production builds (`npm run build` for GitHub Pages / Netlify / local dev) set `__IS_POKI_BUILD__ = false` and do **not** inject `poki-sdk.js` (`distHasPoki=False`).
- `PokiIntegration.isRewardedAdPlatformSupported()` returns `false`, zero third-party ad requests occur, zero fake rewards are granted, and `HintModal` informs players that hint videos require Poki while keeping all 20 levels playable.

---

## 5. Verification Matrix (`PASSED / FAILED / NOT TESTED / NOT VERIFIED`)

| Verification Check | Status | Details / Evidence |
| --- | --- | --- |
| TypeScript check (`npm run typecheck`) | **PASSED** | `0` errors after final edit. |
| ESLint (`npm run lint`) | **PASSED** | `0` errors (`16` pre-existing warnings in unrelated/existing files). |
| Unit & Solver Suite (`npm test -- --no-coverage`) | **PASSED** | `39/39` test files, `286/286` tests passed (including `RewardedHintSystem.test.ts`). |
| Automated 20-Level Validation (`npm run validate:levels`) | **PASSED** | `20/20` handcrafted levels passed schema validation, solver, and replay verification; `src/levels/levelsData.ts` unmodified. |
| Production & Poki Builds (`build`, `build:poki`) | **PASSED** | Clean Vite builds (`dist/` & `dist-poki/`); verified `dist/index.html` omits `poki-sdk.js` while `dist-poki/index.html` injects `https://game-cdn.poki.com/scripts/v2/poki-sdk.js`. |
| Playwright E2E Suite (`rewarded-hints.spec.ts` + 4 regression suites) | **PASSED** | `22/22` tests passed in headless MS Edge (`--workers=1`) covering desktop & mobile viewports, modal isolation, mocked `PokiSDK.rewardedBreak` true/false/lock, reload persistence, and non-Poki fallback (`screenshots/hint-modal-*.png`). |
| Poki Build (`dist-poki`) Local Preview with Mocked `PokiSDK` | **PASSED** | Confirmed `isRewardedAdPlatformSupported() === true` natively from `__IS_POKI_BUILD__` without overrides, unlocking Level 7 Hint 01 via mocked `PokiSDK.rewardedBreak() -> true`. |
| Live GitHub Pages Production Verification | **PASSED** | Verified updated `dist/` live at `https://rahuman06.github.io/The-Other-Side/` (post-deploy). |
| Poki Inspector External Tool & Live Poki Video Fill | **NOT TESTED** | Live external Poki Inspector server and real filled Poki video creative were not executed locally (SDK flows verified via mocked `window.PokiSDK`). |
| Physical Mobile Devices (Real iOS / Android Hardware) | **NOT TESTED** | Verified via headless Chromium/Edge mobile emulation only. |

---

## 6. Remaining Issues

- Real live video ad fill from Poki CDN and external Poki Inspector event timeline inspection remain `NOT TESTED` until uploaded/previewed inside Poki's hosted Inspector environment.
