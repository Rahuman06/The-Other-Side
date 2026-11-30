# 20-LEVEL GAMEPLAY REGRESSION REPORT — THE OTHER SIDE

**Date:** 2026-11-30  
**Branch:** `qa/mobile-objectguide-polish`  
**Verification Scope:**  
1. `npm run validate:levels` — Automated schema validation + BFS State-Space Solver + headless replay across all 20 levels.  
2. `npm test` — Full Vitest suite (`40` files, `290` tests) covering individual level mechanics, exits from Top/Bottom/Left/Right (`ExitEntryAllDirections.test.ts`), checkpoints, surprises, and hazards.  
3. `scratch/qa_exhaustive_runner.mjs` — **Full live browser (`GameScene` WebGL) playthrough of ALL 20 levels (`1..20`)** post-optimization with header geometry measurements and simultaneous dual-exit completion verification.

---

## ALL 20 LEVELS VERIFICATION MATRIX (LIVE BROWSER + BFS SOLVER)

| Level | Title | Chapter | Optimal Steps (BFS) | Live Browser Moves Executed | Header Bounds (`left..right`, max 624) | Live Completion State | Console / Page Errors | Status |
|---:|---|---|---:|---:|---|---|---:|---|
| 01 | Awakening | THE BEGINNING | 4 | 4 | `419.0..616.0` | `WinModal` (`MOVES: 4`) | 0 | **PASSED** |
| 02 | Two Paths | THE BEGINNING | 6 | 6 | `424.0..616.0` | `WinModal` (`MOVES: 6`) | 0 | **PASSED** |
| 03 | The First Connection | THE BEGINNING | 4 | 4 | `351.0..616.0` | `WinModal` (`MOVES: 4`) | 0 | **PASSED** |
| 04 | Alignment | THE BEGINNING | 6 | 6 | `423.0..616.0` | `WinModal` (`MOVES: 6`) | 0 | **PASSED** |
| 05 | The Impossible Choice | THE CONNECTION | 10 | 10 | `339.0..616.0` | `WinModal` (`MOVES: 10`) | 0 | **PASSED** |
| 06 | Detonation | THE CONNECTION | 11 | 11 | `417.0..616.0` | `WinModal` (`MOVES: 11`) | 0 | **PASSED** |
| 07 | Through the Other Side | THE CONNECTION | 7 | 7 | `330.0..616.0` | `WinModal` (`MOVES: 7`) | 0 | **PASSED** |
| 08 | Chain Reaction | THE CONNECTION | 10 | 10 | `391.0..616.0` | `WinModal` (`MOVES: 10`) | 0 | **PASSED** |
| 09 | The Corruption | THE SEPARATION | 12 | 12 | `389.0..616.0` | `WinModal` (`MOVES: 12`) | 0 | **PASSED** |
| 10 | The Turning Blade | THE SEPARATION | 9 | 9 | `368.0..616.0` | `WinModal` (`MOVES: 9`) | 0 | **PASSED** |
| 11 | No Way Back | THE SEPARATION | 11 | 11 | `404.0..616.0` | `WinModal` (`MOVES: 11`) | 0 | **PASSED** |
| 12 | The Countdown | THE SEPARATION | 9 | 9 | `386.0..616.0` | `WinModal` (`MOVES: 9`) | 0 | **PASSED** |
| 13 | Refraction | THE REFLECTION | 8 | 8 | `423.0..616.0` | `WinModal` (`MOVES: 8`) | 0 | **PASSED** |
| 14 | The Frozen Moment | THE REFLECTION | 11 | 11 | `357.0..616.0` | `WinModal` (`MOVES: 11`) | 0 | **PASSED** |
| 15 | Magnetic | THE REFLECTION | 8 | 8 | `431.0..616.0` | `WinModal` (`MOVES: 8`) | 0 | **PASSED** |
| 16 | The Wrong Reflection | THE REFLECTION | 10 | 10 | `343.0..616.0` | `WinModal` (`MOVES: 10`) | 0 | **PASSED** |
| 17 | Two Become One | THE TRUTH | 11 | 11 | `376.0..616.0` | `WinModal` (`MOVES: 11`) | 0 | **PASSED** |
| 18 | The Paradox | THE TRUTH | 22 | 22 | `409.0..616.0` | `WinModal` (`MOVES: 22`) | 0 | **PASSED** |
| 19 | The Fractured Reality | THE TRUTH | 71 | 71 | `345.0..616.0` | `WinModal` (`MOVES: 71`) | 0 | **PASSED** |
| 20 | The Impossible Dimension | THE TRUTH | 106 | 106 | `312.0..616.0` | `EndingScene` (`endingActive: true`) | 0 | **PASSED** |

---

## KEY GAMEPLAY & MECHANIC CHECKS VERIFIED

- **Dual-World Movement & Mirroring:** Horizontal symmetry verified across every level (`left`/`right` inverted on Shadow World, `up`/`down` synchronized).
- **Exits From All 4 Directions (`exit-and-network.spec.ts` & `ExitEntryAllDirections.test.ts`):** Top (`Level 2`), Bottom (`Level 7`), Left & Right (`Level 1`) verified visually centered (`realDeltaY < 1.5px`, `scaleX ≈ 0.52`, `isInExit === true`) and exact move count accuracy (`MOVES: N`).
- **Complex Mechanics:** Switches, Pressure Plates, Blast Doors (`ANY`/`ALL` rules), Bombs & Destructible Cracked Walls, Moving Saws & Time-Locks, Optical Lasers & Rotatable Mirrors & Receivers, Portals (Normal & Corrupted), Collapsing Floors, Magnetic Fields (`ATTRACT`/`REPEL`), Checkpoints, Surprise Events (`surprise-traps.spec.ts`), and `reducedMotion: true` synchronous completion all verified working after the final edits.
- **Note on Levels 19–20 BFS Search:** As expected for deep 71-step and 106-step levels, BFS hits its 25,000-state exploration cap (`Search Limit Reached: YES`) cleanly while still returning valid complete replay solutions (`71` and `106` moves) that win in the live browser.
