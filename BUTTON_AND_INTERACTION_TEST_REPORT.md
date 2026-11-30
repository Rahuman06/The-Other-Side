# BUTTON AND INTERACTION TEST REPORT — THE OTHER SIDE

**Date:** 2026-11-30  
**Branch:** `qa/mobile-objectguide-polish`  
**Automated Suites Verified After Final Edits:** `tests/browser/release-qa.spec.ts`, `tests/browser/ui-ux.spec.ts`, `tests/browser/intro-cinematic.spec.ts`, `tests/browser/outro-cinematic.spec.ts`, `tests/browser/rewarded-hints.spec.ts`, `tests/unit/ModalIsolationAndButtons.test.ts`, and `scratch/qa_exhaustive_runner.mjs`.

---

## 1. UI / BUTTON BUGS FOUND AND FIXED

1. **Mobile `ControlsGuide` Footer Overlapping Floating Touch D-Pad (`src/ui/ControlsGuide.ts`, `src/scenes/GameScene.ts`):**
   - *Observed Defect:* On `360×800` and `844×390` touch viewports (`audit-baseline-mobile-*.png`), `WASD / ARROWS : MOVE  •  R : RESTART` and `H : HINT  •  P : PAUSE  •  ONE MIND` remained visible underneath `#btn-mobile-left`, `#btn-mobile-right`, and `#btn-mobile-down`, causing text clipping/overlap.
   - *Fix:* Added `setVisible`/`isVisible`/`destroy` on `ControlsGuide` and synchronized `ControlsGuide` visibility inversely with `MobileControlsOverlay` in `GameScene.create`, `closeChildModalToContext`, `togglePause`, and `window.resize`. Verified visually in `screenshots/qa-hud-fixed-844x390.png` and `screenshots/qa-hud-fixed-360x800.png`.
2. **`HintModal` Rapid Double-Tap Auto-Collapse Guard (`src/ui/HintModal.ts`):**
   - *Observed Defect:* Under parallel CPU contention (`rewarded-hints.spec.ts`), a second rapid click landing slightly after `180ms` toggled a newly unlocked hint back off (`revealedTier: null`).
   - *Fix:* Recorded `lastUnlockAt` on free credit and rewarded-ad unlocks and guarded against accidental auto-collapse within `450ms` of unlock while preserving normal manual Hide/Reveal toggling.
3. **Reduced Motion Synchronous Turn Soft-Lock (`src/engine/TurnEngine.ts`):**
   - *Observed Defect:* With `reducedMotion: true`, `CharacterAnimator.animateMove()` invokes `onComplete` synchronously inside `onMoveCommitted`, clearing `transactionActive` *before* `TurnEngine.handleInput` called `this.beginAnimation()`, locking input after Turn 1.
   - *Fix:* Moved `this.beginAnimation()` before `this.events.onMoveCommitted?.(result)` and added regression test in `tests/unit/MovementAndPuzzleFoundation.test.ts`.

---

## 2. VERIFIED BUTTON & INTERACTION MATRIX

| Screen / Component | Interactive Control | Action & Outcome Verified | Minimum Hitbox >= 48px | Status |
|---|---|---|---|---|
| **CinematicIntroScene** | `SKIP INTRO` / `Space` / Tap | Stops cues cleanly and transitions to `MenuScene` (`intro-cinematic.spec.ts`) | Verified | **PASSED** |
| **MenuScene (Main)** | `PLAY` (`menu-play`) | Launches `CinematicIntroScene` -> Level 1 (`ui-ux.spec.ts`) | Yes (`320×48`) | **PASSED** |
| **MenuScene (Main)** | `CONTINUE` (`menu-continue`) | Appears when progress saved; starts latest unlocked level | Yes (`320×48`) | **PASSED** |
| **MenuScene (Main)** | `LEVEL SELECTION` (`menu-level-select`) | Opens 20-level grid (`showLevelSelect`), disables main menu zones | Yes (`320×48`) | **PASSED** |
| **MenuScene (Main)** | `OBJECT GUIDE` (`menu-guide`) | Opens `ObjectGuideModal` with focus trap & backdrop block | Yes (`320×48`) | **PASSED** |
| **MenuScene (Main)** | `SETTINGS` (`menu-settings`) | Opens `SettingsModal` (`release-qa.spec.ts`) | Yes (`320×48`) | **PASSED** |
| **MenuScene (Main)** | `PROLOGUE` (`menu-intro`) | Plays story prologue from Main Menu | Yes (`320×48`) | **PASSED** |
| **Level Select Grid** | Cards `1..20` (`level-card-*`), `BACK`, `✕` | Locked levels (`level-card-2`) ignore clicks; unlocked start `GameScene`; `BACK`/`✕` restore Main Menu (`qa_exhaustive_runner`) | Yes (`>=48px` Zones) | **PASSED** |
| **ObjectGuideModal** | 6 Category Tabs, `← PREV`, `NEXT →`, `✕` | Paginates `1/10 .. 10/10`, switches tabs across 3 cycles with zero object leak (`tabObjCount === 18`), closes cleanly | Yes (`Math.max(48, w/h)`) | **PASSED** |
| **SettingsModal** | `SOUND` Mute, Master/Music/SFX Sliders, `REDUCED MOTION`, `OBJECT GUIDE`, `RESET PROGRESS`, `CLOSE`, `✕` | Sliders drag & persist cleanly (`masterVolume`, `musicVolume`, `sfxVolume`); Mute & Reduced Motion persist (`release-qa.spec.ts` + `qa_exhaustive_runner`) | Yes (`Math.max(48, w/h)`) | **PASSED** |
| **Confirm Reset Modal** | `CONFIRM`, `CANCEL`, `✕` | Prompts safely before wiping progress (`MenuScene.ts`) | Yes (`Math.max(48, w/h)`) | **PASSED** |
| **Gameplay HUD (`Header`)** | `HINT`, `RESTART`, `PAUSE` | Opens `HintModal` (pausing turn engine & mobile overlay); `RESTART` resets moves (`0`); `PAUSE` opens `PauseModal` | Yes (`>= 48×48` Zone) | **PASSED** |
| **PauseModal** | `RESUME`, `RESTART LEVEL`, `OBJECT GUIDE`, `SETTINGS`, `MAIN MENU`, `✕` | Resumes via Poki `commercialBreak`; sub-modals (`ObjectGuide`, `Settings`) hide `PauseModal` cleanly and restore `PauseModal` on close (`release-qa.spec.ts`) | Yes (`Math.max(48, w/h)`) | **PASSED** |
| **HintModal** | Tier 1–3 Action Buttons, `CLOSE`, `✕` | Enforces sequential 1→2→3 tiers, consumes 3 shared free credits globally (`Levels 1,5,10`), invokes `PokiSDK.rewardedBreak` at 0 credits (`rewarded-hints.spec.ts`) | Yes (`Math.max(48, w/h)`) | **PASSED** |
| **WinModal** | `NEXT LEVEL`, `PLAY AGAIN`, `LEVEL SELECTION`, `MAIN MENU`, `✕` | Advances cleanly to `N + 1`, replays level, opens Level Select, exits cleanly | Yes (`Math.max(48, w/h)`) | **PASSED** |
| **EndingScene** | `SKIP`, `PLAY AGAIN`, `MAIN MENU` | Respects `800ms` grace guard; `PLAY AGAIN` preserves best scores; `MAIN MENU` returns to MenuScene (`outro-cinematic.spec.ts` + `qa_exhaustive_runner`) | Yes (`>=48px`) | **PASSED** |
| **Mobile Touch D-Pad** | `#btn-mobile-left`, `#btn-mobile-right`, `#btn-mobile-up`, `#btn-mobile-down` + Canvas Swipe | Verified visible bounds `>= 64×64px` (`72×72` portrait, `64×64` landscape, `80×80` tablet), hidden in modals/pause, solves Level 1 via taps (`qa_exhaustive_runner`, `release-qa.spec.ts`) | Yes (`64–80px`) | **PASSED** |
