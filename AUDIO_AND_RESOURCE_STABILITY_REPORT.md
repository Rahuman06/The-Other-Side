# AUDIO AND RESOURCE STABILITY REPORT — THE OTHER SIDE

**Date:** 2026-11-30  
**Branch:** `qa/mobile-objectguide-polish`  
**Verified Suites:** `tests/unit/AudioEngine.test.ts` (`13` tests), `tests/browser/audio.spec.ts`, `tests/browser/release-qa.spec.ts`, `tests/browser/rewarded-hints.spec.ts`, and `scratch/qa_exhaustive_runner.mjs`.

---

## 1. AUDIO ARCHITECTURE & VERIFIED DEFAULTS

- **Synthesized Web Audio Pipeline (`src/audio/AudioContextManager.ts`, `AtmosphericMusic.ts`, `SoundEffects.ts`, `AudioManager.ts`):**
  - Zero external MP3/OGG audio network dependencies; procedural Web Audio API synthesis avoids mobile network decode latency or corrupt audio streams.
  - Default volumes verified in both `StorageManager.getDefaultProgress()` (`0.85` Master, `0.85` Music, `0.85` SFX, `muted: false`) and live browser execution (`qa_exhaustive_runner`).
  - Master bus routes `musicGain` + `sfxGain` -> `masterGain` -> `DynamicsCompressorNode` (`threshold: -6 dB`, `knee: 18`, `ratio: 4`, `attack: 0.012s`, `release: 0.15s`) -> `destination` to prevent mobile speaker digital clipping.

---

## 2. LIFECYCLE, AUTOPLAY, VISIBILITY & AD SUSPENSION VERIFICATION

| Test Case / Transition | Verified Behavior | Result |
|---|---|---|
| **Browser Autoplay Unlock** | Deferred `AudioContext` attaches passive capture listeners on `pointerdown`, `touchstart`, `keydown`, `click` and removes listeners immediately after `ctx.resume()` resolves (`isAudioUnlocked === true`) | **PASSED** |
| **Settings Sliders & Mute Persistence** | `Master`, `Music`, `SFX` sliders (`VolumeSlider`) and `SOUND ON/OFF` persist across page reloads via `StorageManager` (`release-qa.spec.ts`, `audio.spec.ts`) | **PASSED** |
| **Music Transitions & Chapter Themes** | Menu music -> gameplay chapter music (`THE BEGINNING` .. `THE TRUTH`) -> gameplay tension states (`normal`, `hazard_proximity`, `bomb_countdown`, `death`, `respawn`, `level_complete`, `ending`) transition cleanly without orphan oscillator leaks | **PASSED** |
| **Poki Commercial & Rewarded Ad Suspension** | `PokiIntegration.commercialBreak` & `requestRewardedBreak` invoke `audio.suspendForAd()` (muting + suspending context), guarantee `audio.resumeFromAd()` in `finally` even if SDK rejects or returns `false`, and preserve user's prior mute setting (`rewarded-hints.spec.ts`) | **PASSED** |
| **Tab Hide / Switch (`visibilitychange` & `blur`)** | Observed live `visibilitychange` hide/restore dispatch cleanly suspends Web Audio on hide and resumes on foreground with zero errors (`AudioContextManager.ts` + `qa_exhaustive_runner`) | **PASSED** |
| **Sound Effects Trigger Coverage** | Verified UI clicks, footsteps (Real & Shadow), exit arrival, switch toggle, portal warp, bomb explosion, respawn, win chime, and surprise cues execute with 0 exceptions | **PASSED** |

---

## 3. RESOURCE, CACHE & MEMORY STABILITY

- **Heap Stability (`perf_probe.mjs` on Level 19):**
  - `360×800` Portrait: **`20.94 MB`** used / `32.79 MB` total JS heap
  - `844×390` Landscape: **`24.34 MB`** used / `32.79 MB` total JS heap
  - `844×390` 4x CPU Sim: **`19.55 MB`** used / `34.79 MB` total JS heap
  - `1024×768` Tablet: **`19.39 MB`** used / `33.29 MB` total JS heap
  - `1920×1080` Desktop: **`18.80 MB`** used / `33.03 MB` total JS heap
- **Teardown Cleanup Verified Across 20+ Scene Restarts (`GameScene.shutdown()`):**
  - Removes `window` `resize` listener, `this.scale` resize listener, detaches `InputController`, destroys all pooled `bombLabels`, `exitLabels`, `turnStaticImage`, `sawSpritePool` (`puzzleRenderer.resetCache()`), `vfxManager`, `characterAnimator`, stops all tweens/music, and maintains **0** leaked `ObjectGuideModal` tab objects (`tabObjCount === 18` across 3 full tab cycles).
