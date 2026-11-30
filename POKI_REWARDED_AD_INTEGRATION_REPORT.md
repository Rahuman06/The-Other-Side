# THE OTHER SIDE — Poki Rewarded Ad Integration Report

**SDK:** Official Poki SDK v2 (`https://game-cdn.poki.com/scripts/v2/poki-sdk.js`)  
**Build Flag:** `__IS_POKI_BUILD__` (`vite.config.ts`, `true` when `vite build --mode poki`)  

---

## 1. Platform Configuration & Build Separation

- **`dist-poki` (`npm run build:poki`):**
  - `vite.config.ts` injects `<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>` into `dist-poki/index.html` and compiles `__IS_POKI_BUILD__ = true`.
  - `PokiIntegration.isRewardedAdPlatformSupported()` returns `true` out-of-the-box without relying on URL/hostname inspection.
- **`dist` (`npm run build` for GitHub Pages / Netlify / Local Dev):**
  - Does **not** include `poki-sdk.js` (`distHasPoki = False`) and compiles `__IS_POKI_BUILD__ = false`.
  - No third-party ad networks (AdMob, Unity Ads, etc.) are loaded or initialized, and rewarded break requests return `{ rewarded: false, status: 'unsupported_platform' }`.

---

## 2. Official Poki SDK Rewarded Break Flow (`src/poki/PokiIntegration.ts`)

Rewarded breaks are requested only after all **3 global free hint credits** (`freeHintsRemaining === 0`) have been used. `PokiIntegration.requestRewardedBreak(onPause, onResume)` executes the following sequence:

1. **Duplicate / Re-entrancy Guard:** If `this.isAdPlaying === true`, immediately returns `{ rewarded: false, status: 'in_progress' }` without touching `window.PokiSDK`.
2. **Explicit Platform Check:** If `!this.isRewardedAdPlatformSupported()`, returns `{ rewarded: false, status: 'unsupported_platform' }` with zero SDK calls or fake grants.
3. **Initialization Readiness Check:** If `!this.isInitialized`, returns `{ rewarded: false, status: 'not_ready' }` without calling `PokiSDK.rewardedBreak()`.
4. **SDK Availability Check:** If `!this.isAvailable || !window.PokiSDK || typeof window.PokiSDK.rewardedBreak !== 'function'`, returns `{ rewarded: false, status: 'unavailable', message: 'No video is available right now. Please try again later.' }`.
5. **Pause Gameplay & Lifecycle:**
   - Opening `HintModal` from `GameScene` already pauses `turnEngine`, disables `Header`, `InputController`, and `MobileControlsOverlay`, and invokes `pokiBridge.gameplayStop()`.
   - Calling `this.gameplayStop()` inside `requestRewardedBreak()` is guarded by `if (!this.isGameplayActive) return;` so duplicate consecutive `gameplayStop()` calls never occur.
   - `ensurePaused()` runs `AudioManager.getInstance().suspendForAd()` before/on `PokiSDK.rewardedBreak()` callback so game audio is muted & `AudioContext` suspended for the ad duration.
6. **Strict Verification:**
   - Awaits `const rawSuccess = await window.PokiSDK.rewardedBreak(() => ensurePaused())`.
   - Unlocks a hint **only** when `rawSuccess === true` (strict boolean equality). Returns `false` for `false`, non-boolean values, `undefined`, or thrown errors.
7. **Guaranteed Cleanup & Resume:**
   - In `finally`, resets `this.isAdPlaying = false` and invokes `onResume()` -> `AudioManager.getInstance().resumeFromAd()`, restoring saved `muted`, `masterVolume`, `musicVolume`, and `sfxVolume` from `StorageManager`.
   - When the user closes `HintModal`, `GameScene` resumes `turnEngine`, restores HUD/keyboard/mobile controls, and fires `pokiBridge.gameplayStart()` once.

---

## 3. Error & Unavailability Handling

| Condition | Behaviour | Hint Granted? | Gameplay Impact |
| --- | --- | --- | --- |
| Poki SDK not finished initializing | Returns `status: 'not_ready'`; displays friendly wait message in `HintModal`. | **No** | Controls stay responsive; player can close modal cleanly. |
| `PokiSDK.rewardedBreak()` resolves `false` (no fill / skipped / closed) | Displays `"No video is available right now. Please try again later."` | **No** | Audio & modal controls restore immediately; Close returns to active game. |
| `PokiSDK.rewardedBreak()` throws an exception | Caught cleanly; resets `isAdPlaying = false` and restores audio in `finally`. | **No** | Never leaves game frozen or permanently muted/paused. |
| Non-Poki build (`dist/` / GitHub Pages / Netlify / dev) | Displays `"Hint videos are only available on supported platforms (Poki)."` | **No** | Game stays 100% playable across all 20 levels. |
| Repeated rapid clicks on `WATCH AD TO UNLOCK` | Blocked by `HintModal.isAdPending` + `PokiIntegration.isAdPlaying`. | **At most 1 per verified `true` break** | Zero duplicate SDK calls or duplicate rewards. |

---

## 4. Verification Status

| Item | Status | Evidence |
| --- | --- | --- |
| Strict `rawSuccess === true` verification & error/false/non-boolean handling | **PASSED** | `tests/unit/RewardedHintSystem.test.ts` (10/10 unit tests passed) |
| Sequential `gameplayStop()` -> `rewardedBreak()` -> `gameplayStart()` without duplicates | **PASSED** | `tests/browser/rewarded-hints.spec.ts` (verified via `__POKI_CALLS__` trace in MS Edge) |
| `dist-poki` (`--mode poki`) script injection + native `isRewardedAdPlatformSupported() === true` | **PASSED** | Checked `dist-poki/index.html` (`pokiHasSdk=True`) & ran `dist-poki` preview check against mocked `window.PokiSDK` |
| `dist/` (`npm run build`) excludes `poki-sdk.js` & blocks rewarded ads cleanly | **PASSED** | Checked `dist/index.html` (`distHasPoki=False`) & verified non-Poki fallback in `rewarded-hints.spec.ts` |
| External Poki Inspector Tool & Real Filled Video Ad | **NOT TESTED** | Hosted Poki Inspector runtime & real Poki video ad server fill were not tested locally (tested with mocked `window.PokiSDK` implementations) |
