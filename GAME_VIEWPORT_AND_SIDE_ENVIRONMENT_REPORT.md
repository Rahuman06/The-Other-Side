# THE OTHER SIDE — Full-Screen Environment & Viewport Border Report

**Game:** THE OTHER SIDE (`TWO WORLDS. ONE MIND.`)  
**Commit (Code & Tests):** `de5bb87` (`master` / `main`)  
**GitHub Pages Deploy:** `41c8b65` (`gh-pages`, `https://rahuman06.github.io/The-Other-Side/`)  

---

## 1. Preserved Game Dimensions & Aspect Ratio

All core game dimensions, resolution, scaling mode, layout, typography, and level geometry were preserved without alteration:

- **Logical Canvas Dimensions (`src/core/config.ts`):** `1280 × 720`
- **Scaling Mode:** `Phaser.Scale.FIT` (`16:9` aspect ratio locked)
- **Measured Browser Canvas Geometry:**

| Viewport | CSS Viewport | Internal Canvas | Rendered `#game-container canvas` | Aspect Ratio | Overflow (`X / Y`) |
| --- | --- | --- | --- | --- | --- |
| Desktop HD | `1366 × 768` | `1280 × 720` | `1365.33 × 768` | `1.7778` | `false / false` |
| Desktop Widescreen | `1440 × 900` | `1280 × 720` | `1440 × 810` | `1.7778` | `false / false` |
| Desktop Full HD | `1920 × 1080` | `1280 × 720` | `1920 × 1080` | `1.7778` | `false / false` |
| Ultrawide | `2560 × 1080` | `1280 × 720` | `1920 × 1080` | `1.7778` | `false / false` |
| Tablet Landscape | `1024 × 768` | `1280 × 720` | `1024 × 576` | `1.7778` | `false / false` |
| Mobile Landscape | `844 × 390` | `1280 × 720` | `693.33 × 390` | `1.7778` | `false / false` |
| Mobile Portrait | `390 × 844` | `1280 × 720` | `390 × 219.38` | `1.7778` | `false / false` |

- `#backdrop-canvas` maintains `pointer-events: none` (`z-index: 0`), ensuring zero interception of pointer, touch, mouse, or keyboard input and zero page scrolling.

---

## 2. Surrounding Environment & Outer Viewport Border Architecture

All side-environment and framing logic lives in `src/rendering/BackdropRenderer.ts` and renders purely into the background `<canvas id="backdrop-canvas">`:

### Surrounding Dual-World Atmosphere (`'menu'` and `'game'` modes)
- **Clip Isolation:** During `'game'` mode, rendering is clipped via an `evenodd` mask covering the full viewport minus `vp = getGameViewportRect(w, h)`, preventing any interior overdraw or bleed into the Phaser game canvas. When a `16:9` viewport leaves no outer margin (`hasSurround === false`), outer particle updates are skipped cleanly.
- **Left Side — Real World:** Soft white/alabaster gradients, slow-moving light rays, floating dust particles, gentle glowing orbs, subtle geometric patterns, and atmospheric caustic light waves.
- **Right Side — Shadow World:** Deep obsidian/charcoal nebular gradients, drifting cyan energy waves/pulses, floating shadow particles, faint glowing trails (`shadowTrails` pool of `8`), minimal geometric motifs (`geometricNodes` pool of `8`), and subtle constellation nodes.
- **Central Continuity:** Restrained cyan dimensional seam ticks and bridge glow aligned at `x = halfW` above and below the game viewport, connecting both halves outside the active playfield.

### Outer Viewport Border (`renderViewportBorder()`)
- Rendered strictly **outside** `vp` (inset outward from the game canvas edge) so no game pixels or HUD edges are covered:
  - Subtle outer ambient drop contrast + crisp dual-contrast frame (dark hair-line stroke on bright alabaster left, bright neutral stroke on deep obsidian right) with restrained cyan top/bottom/corner highlights.
  - Minimal L-shaped corner brackets and top/bottom central cyan split markers aligning with the central dividing line.

### Performance, Accessibility & Lifecycle
- Fixed preallocated object pools (no per-frame heap allocation) and clamped delta timing (`min(delta, 50ms)`).
- Automatic animation pause via `visibilitychange` when backgrounded.
- Syncs both system `prefers-reduced-motion` and the in-game Settings Reduced Motion toggle via `BackdropRenderer.setReducedMotion()` wired in `MenuScene.ts`, `GameScene.ts`, and `SettingsModal.ts`.

---

## 3. Files Modified & Added

- `src/rendering/BackdropRenderer.ts` — Full surrounding dual-world layers in both `'menu'` and `'game'` modes, `evenodd` exterior clip mask, `renderViewportBorder()`, `shadowTrails` & `geometricNodes` pools, and `setReducedMotion()` support.
- `src/rendering/MenuScene.ts` — Synchronized `BackdropRenderer.setReducedMotion(...)` on initialization.
- `src/scenes/GameScene.ts` — Synchronized `BackdropRenderer.setReducedMotion(...)` cleanly.
- `src/ui/SettingsModal.ts` — Updated Reduced Motion toggle to propagate immediately to `BackdropRenderer.setReducedMotion(...)`.
- `src/scenes/PreloadScene.ts` — Changed `this.scene.restart()` in `triggerRetry` to `this.scene.restart({})` so one-shot error/test init payloads do not persist across retries.
- `tests/browser/side-environment.spec.ts` — Browser QA suite verifying preserved `1280×720` `16:9` dimensions, zero overflow, `pointer-events: none`, continuous pixel animation in left/right exterior wings, non-blocking mobile touch & keyboard Level 1 completion, and multi-viewport screenshot capture.
- `tests/browser/exit-and-network.spec.ts` — Unregistered any Service Worker before retry-route test and replaced fixed `300ms` delay with deterministic `waitForFunction`.
- `screenshots/env-desktop-1366x768.png`, `screenshots/env-desktop-1440x900.png`, `screenshots/env-desktop-1920x1080.png`, `screenshots/env-mobile-landscape-844x390.png`, `screenshots/env-mobile-portrait-390x844.png`, `screenshots/env-tablet-1024x768.png`, `screenshots/env-ultrawide-2560x1080.png` — Visual verification captures across form factors.
- `the-other-side-poki.zip` — Updated Poki production bundle (`418,921` bytes) built from `dist-poki/`.

---

## 4. Verification Summary

| Check | Outcome | Scope / Notes |
| --- | --- | --- |
| `npm run typecheck` | **PASSED** | `0` TypeScript errors after final edit |
| `npm run lint` | **PASSED** | `0` errors (`16` pre-existing warnings) after final edit |
| `npm test -- --no-coverage` | **PASSED** | `38/38` test files, `276/276` unit & solver tests passed after final edit |
| `npm run validate:levels` | **PASSED** | All `20/20` handcrafted levels validated (`0` edits to level data or solver after run) |
| `npm run build` & `npm run build:poki` | **PASSED** | Clean Vite production bundles (`dist/` and `dist-poki/`) + `the-other-side-poki.zip` (`418,921` bytes) |
| Playwright Browser QA (`msedge`, `--workers=1`) | **PASSED** | `20/20` tests passed across `side-environment.spec.ts`, `release-qa.spec.ts`, `exit-and-network.spec.ts`, and `visual.spec.ts` |
| Live GitHub Pages Verification (`https://rahuman06.github.io/The-Other-Side/`) | **PASSED** | Confirmed live `assets/index-DgRvZzWO.js`, `ERRORS: []`, `1280×720` `16:9` canvas, `overflowX/Y: false`, and crisp surrounding environment + border in screenshots across `1366×768`, `1440×900`, and `844×390` |
| Real Physical iOS / Android Hardware | **NOT TESTED** | Verified via Chromium/Edge mobile emulation and responsive viewports only |
