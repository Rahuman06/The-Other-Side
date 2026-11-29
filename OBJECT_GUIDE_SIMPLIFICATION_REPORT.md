# OBJECT GUIDE SIMPLIFICATION REPORT — THE OTHER SIDE

**Status:** PASSED  
**Date:** 2026-11-29

## Root Cause
- Each card in `src/ui/ObjectGuideModal.ts` previously displayed four verbose, overlapping sections (`WHAT IT IS:`, `HOW IT WORKS:`, `DANGER / LIMITATION:`, `CROSS-WORLD DYNAMICS:`) filled with repetitive phrasing and dense technical wording (`10px–10.5px` font sizes), making the guide slow to scan on desktop and cramped on mobile screens.
- Additionally, resizing the viewport in `MenuScene.ts` while a modal was open could leave `BackdropRenderer` dimmed after `scene.restart()`.

## Changes Made
1. **Short, Accurate Plain-English Copy (`src/ui/ObjectGuideModal.ts`):**
   - Rewrote all 16 entries in `ALL_GUIDE_OBJECTS` (`characters`, `exit`, `switch`, `door`, `saw`, `bomb`, `portal`, `laser_emitter`, `laser_mirror`, `laser_receiver`, `collapsing_floor`, `pressure_plate`, `destructible_wall`, `time_lock`, `movable_block`, `checkpoint`) against the actual implemented mechanics in `CollisionEngine`, `MovementEngine`, and `PuzzleManager`.
   - Removed technical jargon and duplicate filler, giving each entry a clean single-sentence rule (`description`) and a concise actionable `Note:` (`dangerOrLimitation`).
2. **Cleaner Typography & Card Layout (`renderPage`):**
   - Replaced the 4-block dense text stack with 2 scannable lines: crisp `15px` object name, `[ CATEGORY ]` tag, `13px` main rule, and `11.5px` amber/cyan note alongside the exact existing dual-world in-game artwork previews.
3. **Backdrop Dim Cleanup (`src/rendering/MenuScene.ts`):**
   - Added `BackdropRenderer.setDimmed(false)` inside `MenuScene` `SHUTDOWN` cleanup so rotating/resizing never leaves background dimming stuck.

## Files Modified
- [src/ui/ObjectGuideModal.ts](file:///d:/The%20other%20side/src/ui/ObjectGuideModal.ts)
- [src/rendering/MenuScene.ts](file:///d:/The%20other%20side/src/rendering/MenuScene.ts)

## Tests Performed
- `tests/unit/FinalProductionUI.test.ts` (4 tests verifying all 16 guide object IDs, categories, fields, and `renderExactAsset` in both Real & Shadow worlds): **PASSED**
- `tests/browser/release-qa.spec.ts` (Object Guide 6-tab cycling & zero leaked tab object verification): **PASSED**
- `tests/browser/exit-and-network.spec.ts` (Visual screenshot capture on Desktop `1280x720` and Mobile Landscape `844x390` inspected via `read_file` on `screenshots/object-guide-simplified.png` and `screenshots/object-guide-mobile.png`): **PASSED**
- `tests/browser/ui-ux.spec.ts`: **PASSED**

## Remaining Issues
- Physical mobile handset inspection was **NOT TESTED** on real hardware (verified in headless Edge desktop & mobile emulation viewports).
