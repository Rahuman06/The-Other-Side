# THE OTHER SIDE — Production Build & Error Report

**Project:** THE OTHER SIDE  
**Build Verification Date:** 2026-11-30  
**Branch:** `qa/mobile-objectguide-polish`

---

## 1. Static Analysis, Test Suites & Solvability Verification

All automated gates ran cleanly on the final source code with zero failures:

| Verification Gate | Command | Result | Details |
|---|---|---|---|
| TypeScript Typecheck | `npm run typecheck` (`tsc --noEmit`) | **PASSED** | Exit code `0` |
| ESLint Check | `npm run lint` | **PASSED** | `0` errors (`16` pre-existing `@typescript-eslint/no-explicit-any` warnings in test/legacy files) |
| All 20 Level Validation | `npm run validate:levels` | **PASSED** | `20 / 20` levels validated |
| Unit & Puzzle Engine Tests | `npm test` (Vitest) | **PASSED** | `40` test files passed, `290 / 290` tests passed |
| Browser E2E Suite | `npx playwright test --workers=2` (`msedge` `158.0.4370.45`) | **PASSED** | `37 / 37` Playwright tests passed (`2.6m`) |
| 20-Level Exhaustive Live Playthrough | `qa_exhaustive_runner.mjs` (`msedge`, `reducedMotion: true`) | **PASSED** | `20 / 20` levels solved in live `GameScene`, `0` `pageerror`s, `0` level errors, HUD bounds valid |
| Final `dist-poki/` Chrome Matrix | `verify_chrome_poki.mjs` (`chrome` `159.0.8154.34`) | **PASSED** | `5 / 5` viewports clean (`0` errors), Poki SDK hooks verified (`init`, `gameLoadingStart`, `gameLoadingFinished`, `gameplayStart`) |

---

## 2. Production Build Output Inventory

### A. Standard Production Build (`npm run build` -> `dist/`)

| File | Exact Size (Bytes) | Reported / Compressed Size | Role |
|---|---|---|---|
| `dist/index.html` | `8,089 B` | — | Production HTML entry (zero Poki external CDN tag for standalone/GitHub Pages hosting) |
| `dist/sw.js` | `2,093 B` | — | Auto-generated content-hashed Service Worker (`the-other-side-1vk92cy`) |
| `dist/assets/index-Dhaw1NA3.js` | `380,016 B` | `380.02 kB` (`88.51 kB` gzip) | Game logic, scenes, procedural audio, UI & rendering |
| `dist/assets/phaser-0YPJO2g1.js` | `1,481,766 B` | `1,481.77 kB` (`339.84 kB` gzip) | Isolated vendor Phaser chunk for long-term browser caching |

- **Total JS Payload (Uncompressed):** `1,861,782 B` (`~1.78 MiB`)
- **Total JS Payload (Gzipped):** `~428.35 kB`
- **External Runtime Binary Assets:** None (`0` external images, fonts, or audio files; 100% procedural graphics & Web Audio synthesis)

### B. Poki Portal Build (`npm run build:poki` -> `dist-poki/` + `the-other-side-poki.zip`)

| File / Artifact | Exact Size (Bytes) | Role |
|---|---|---|
| `dist-poki/index.html` | `8,164 B` | Includes `<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>` |
| `dist-poki/sw.js` | `2,092 B` | Service Worker for `dist-poki/` |
| `dist-poki/assets/index-C7hN4XBI.js` | `380,016 B` | Game application bundle |
| `dist-poki/assets/phaser-0YPJO2g1.js` | `1,481,766 B` | Vendor Phaser chunk |
| `the-other-side-poki.zip` | `429,741 B` (`~420 KiB`) | Ready-to-upload compressed archive built from `dist-poki/` |

---

## 3. Runtime Error & Warning Audit

- **Uncaught Exceptions (`pageerror`):** `0` across all `37` Playwright E2E specs, `20`-level live playthrough, and `5`-viewport Chrome `dist-poki/` check.
- **Console Errors:** `0` across boot, intro, menu, gameplay, hints, object guide, pause/settings/win modals, ending screen, and offline Service Worker reloads.
- **Asset / Network Errors:** `0` missing textures, broken URLs, or `404` asset requests (zero external binary assets required).
- **Bundle Size Optimization:** Phaser is split into `assets/phaser-0YPJO2g1.js` so code updates only invalidate `assets/index-*.js` (`88.51 kB` gzip).
