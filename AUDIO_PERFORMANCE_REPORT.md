# THE OTHER SIDE — Audio Performance Report

**Audited Modules:**
- `src/audio/AudioContextManager.ts`
- `src/audio/AtmosphericMusic.ts`
- `src/audio/SoundEffects.ts`
- `src/audio/AudioManager.ts`

---

## 1. Architecture Summary
The game synthesizes 100% procedural Web Audio (`AudioContext` -> Master `GainNode` -> Master `DynamicsCompressorNode` limiting peaks at `-6 dB` threshold, `4:1` ratio -> `destination`, split cleanly across `musicGain` and `sfxGain` sub-buses). Zero external audio files are fetched or decoded at runtime.

---

## 2. Defects & Resource Overhead Fixed

1. **Voice-Counter Double-Decrement Bug (`src/audio/SoundEffects.ts` -> `trackVoice()`):**
   - **Before:** Attached both `osc.onended` AND an uncancelled `window.setTimeout` fallback that independently decremented `this.activeVoices`. Whenever `onended` fired reliably, `activeVoices` was decremented twice per sound, corrupting voice accounting under sustained multi-SFX play.
   - **After:** Added a `released` idempotency guard (`let released = false`) and cancelled the fallback timer inside `release()` when `onended` fires normally. Verified via fake-timer unit test in `tests/unit/PerformanceOptimization.test.ts`.
   - Also extended primary voice tracking to `playSwitch()` and `playBombExplosion()` (which previously bypassed `trackVoice()`), keeping concurrent SFX bounded by `MAX_CONCURRENT_VOICES = 6` alongside `playStep()`'s `70 ms` rate limiter.

2. **Explosion Noise Buffer Allocation Elimination (`src/audio/SoundEffects.ts` -> `getWhiteNoiseBuffer()`):**
   - **Before:** `playBombExplosion()` generated a fresh `450 ms` `AudioBuffer` and populated `sampleRate * 0.45` random floats (~19,845 iterations on the main thread) on every detonation.
   - **After:** Cached the generated mono white-noise `AudioBuffer` per `AudioContext` inside `private noiseBuffers: WeakMap<AudioContext, AudioBuffer>`.

3. **Untracked Filter Timer & Stale Node Accumulation (`src/audio/AtmosphericMusic.ts`):**
   - **Before:** `synthesizePianoNote()` scheduled an untracked `window.setTimeout(..., 3500)` to disconnect `pianoFilter` outside `this.timerIds`. Over long sessions or rapid music switches, timers could execute after `stop()`, and `timerIds` accumulated executed handles until `stop()`. Furthermore, `triggerLevelCompleteBloom()` and `triggerEndingClimax()` inserted temporary chord `OscillatorNode`/`GainNode` instances into `this.activeNodes` without `onended` cleanup.
   - **After:** Tracked `cleanupTimer` inside `this.timerIds`, spliced completed menu piano sequencer and cleanup timer IDs out of `this.timerIds` upon execution, and added `osc.onended` removal for bloom/climax nodes.

---

## 3. Lifecycle & Tab-Visibility Verification
- Confirmed via `tests/unit/AudioEngine.test.ts` (13 passing tests), `tests/unit/PerformanceOptimization.test.ts` (3 passing tests), and `tests/browser/audio.spec.ts` + `tests/browser/release-qa.spec.ts` (Chromium autoplay unlock, volume sliders, Poki `commercialBreak` / `rewardedBreak` suspend/resume hooks, mute persistence, and rapid restarts): zero Web Audio exceptions or clipping across all runs.
