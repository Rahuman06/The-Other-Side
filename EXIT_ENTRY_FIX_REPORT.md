# EXIT ENTRY FIX REPORT — THE OTHER SIDE

**Status:** PASSED  
**Date:** 2026-11-29

## Root Cause
1. **Simultaneous Tween Conflict on Vertical Approach (`GameScene.ts` + `CharacterAnimator.ts`):**
   - Inside `GameScene.onMoveCommitted()`, `characterAnimator.playExitArrival(isReal)` was called **before** `characterAnimator.animateMove(..., targetX, targetY, ...)`.
   - `CharacterAnimator.playExitArrival()` created a `120ms` yoyo tween directly on `container.y` (`container.y - 5` back to the pre-move `oldY`). When a character approached an exit from **Top** or **Bottom** (`up` or `down`), `animateMove()` and `playExitArrival()` fought over `container.y` simultaneously, pulling the character back out toward the edge (`oldY`) instead of settling cleanly inside the exit cell.
2. **Simultaneous Win Skip & Premature Modal Overlap (`TurnEngine.ts` + `GameScene.ts`):**
   - `TurnEngine.handleInput()` fired `onLevelComplete()` synchronously **before** `onMoveCommitted(result)`, popping up `WinModal` before characters finished animating into the exits and before `movesCount++` executed (producing an off-by-one move display on `WinModal` vs HUD Header).
   - `GameScene.onMoveCommitted()` also skipped arrival visuals whenever `bothAtExit` was true (`if (!bothAtExit)`).

## Changes Made
1. **`src/rendering/CharacterAnimator.ts`:**
   - Replaced the conflicting `container.y` yoyo tween in `playExitArrival()` with direction-independent, centered exit animations `enterExit(isReal, onComplete?)` and `leaveExit(isReal)` + `setExitState(isReal, inExit)`, operating solely on `scaleX/scaleY` (`0.52`) and `alpha` (`0.42`) **after** `animateMove()` or `animatePortalWarp()` lands cleanly on the exit cell center `(targetX, targetY)`.
   - Killed stale container tweens cleanly inside `animateMove()` and `triggerRespawn()`, restoring scale/alpha when stepping back out of an exit or respawning at a checkpoint.
2. **`src/engine/TurnEngine.ts`:**
   - Kept `this.gameState = 'COMPLETED'` synchronous when `bothAtExit` becomes true, and fired `onMoveCommitted(result)` before `onLevelComplete()` so `movesCount` and movement visuals commit cleanly before completion callbacks run.
3. **`src/scenes/GameScene.ts` & `src/rendering/PuzzleObjectRenderer.ts`:**
   - Synced initial exit visuals in `createCharacters()` and `onRespawn()`.
   - Triggered `enterExit()` after movement/portal completion callbacks finish (`onAnimationDone`), and queued `pendingWinModal` so `WinModal` opens immediately after both characters settle visibly inside their exits.
   - Adjusted occupied `"EXIT"` text alpha to `0.25` in `PuzzleObjectRenderer.ts` so the entered character silhouette reads clearly inside the doorway frame.

## Files Modified
- [src/rendering/CharacterAnimator.ts](file:///d:/The%20other%20side/src/rendering/CharacterAnimator.ts)
- [src/engine/TurnEngine.ts](file:///d:/The%20other%20side/src/engine/TurnEngine.ts)
- [src/scenes/GameScene.ts](file:///d:/The%20other%20side/src/scenes/GameScene.ts)
- [src/rendering/PuzzleObjectRenderer.ts](file:///d:/The%20other%20side/src/rendering/PuzzleObjectRenderer.ts)
- [tests/unit/ExitEntryAllDirections.test.ts](file:///d:/The%20other%20side/tests/unit/ExitEntryAllDirections.test.ts) (new)
- [tests/browser/exit-and-network.spec.ts](file:///d:/The%20other%20side/tests/browser/exit-and-network.spec.ts) (new)

## Tests Performed
- **Unit & Integration (`npm run validate:levels`, `npm test -- --no-coverage`):**
  - 20/20 levels validated cleanly via BFS solver and trace replay (`validate:levels`).
  - `38/38` test files, `276/276` tests passed, including all 6 tests in `ExitEntryAllDirections.test.ts` testing Top (`down`), Bottom (`up`), Left (`right`), Right (`left`), early entry + exit departure + re-entry (`SIMULTANEOUS`), and paired checkpoint hazard recovery near exits. **PASSED**
- **Browser End-to-End Playwright (`tests/browser/exit-and-network.spec.ts` + Levels 11, 16–20):**
  - Level 2 (Top approach `ArrowDown`): verified `realContainer.y` / `shadowContainer.y` within `< 1.5px` of exit center, `scale ~ 0.52`, `isInExit === true`, accurate `MOVES: 6` on both HUD & `WinModal`. **PASSED**
  - Level 7 (Bottom approach `ArrowUp` after portal): verified exit centering within `< 1.5px`, `scale ~ 0.52`, `isInExit === true`, `MOVES: 7`. **PASSED**
  - Level 1 (Left/Right mirrored approach `ArrowRight`): verified both exits entered cleanly and `WinModal` matched HUD moves. **PASSED**
  - `level16.spec.ts` through `level20.spec.ts`, `surprise-traps.spec.ts`, `outro-cinematic.spec.ts`: **PASSED**

## Remaining Issues
- None identified. All 20 approved levels, paired exit completion rules, and checkpoint mechanics remain unchanged.
