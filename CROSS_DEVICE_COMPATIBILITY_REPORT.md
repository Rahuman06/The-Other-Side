# THE OTHER SIDE — Cross-Device & Cross-Browser Compatibility Report

**Project:** THE OTHER SIDE (`1280×720` / `16:9` dual-world puzzle game)  
**Test Date:** 2026-11-30  
**Target Environments Evaluated:** Chromium-based browsers (Microsoft Edge `158.0.4370.45`, Google Chrome `159.0.8154.34`) across mobile portrait, mobile landscape, tablet, laptop, and desktop viewports (`dist/` and `dist-poki/`).

---

## 1. Browser Engine Coverage Matrix

| Browser / Platform | Version / Environment | Test Result | Evidence & Scope |
|---|---|---|---|
| **Microsoft Edge** | `158.0.4370.45` (Windows headless) | **PASSED** | Full Playwright suite (`37/37` tests passed), 20-level exhaustive playthrough (`20/20` solved), Level 19 `perf_probe.mjs` across 5 viewports + `4×` CPU throttle |
| **Google Chrome** | `159.0.8154.34` (Windows headless) | **PASSED** | `verify_chrome_poki.mjs` on final `dist-poki/` bundle across all 5 viewports + Poki SDK lifecycle verification (`init`, `gameLoadingStart`, `gameLoadingFinished`, `gameplayStart`) |
| **Mozilla Firefox** | Playwright `firefox` binary | **NOT TESTED** | Playwright `firefox` executable not installed on test host (`Executable doesn't exist`) |
| **Apple Safari / WebKit** | Playwright `webkit` binary | **NOT TESTED** | Playwright `webkit` executable not installed on test host (`Executable doesn't exist`) |
| **Physical Mobile / Tablet Devices** | Real Android / iOS hardware | **NOT TESTED** | Tested via emulated viewports, pointer/touch events, and Chrome DevTools `4×` CPU slowdown; no physical phone/tablet attached |

---

## 2. Multi-Viewport Layout, Aspect Ratio & Canvas Integrity

Verified via `verify_chrome_poki.mjs` in **Chrome `159.0.8154.34`** on `dist-poki/` and `perf_probe.mjs` in **Edge `158.0.4370.45`**:

| Form Factor | Viewport (`W×H`) | Rendered Canvas (`W×H`) | Aspect Ratio | Scroll Overflow (`X / Y`) | Poki Tag Present | Runtime / Console Errors |
|---|---|---|---|---|---|---|
| Mobile Portrait | `360×800` | `360 × 202.5` | `1.778` (`16:9`) | `false / false` | `true` | `0` |
| Mobile Landscape | `844×390` | `693.33 × 390` | `1.778` (`16:9`) | `false / false` | `true` | `0` |
| Tablet Landscape | `1024×768` | `1024 × 576` | `1.778` (`16:9`) | `false / false` | `true` | `0` |
| Laptop | `1366×768` | `1365.33 × 768` | `1.778` (`16:9`) | `false / false` | `true` | `0` |
| Desktop Full HD | `1920×1080` | `1920 × 1080` | `1.778` (`16:9`) | `false / false` | `true` | `0` |

### Key Responsive & Cross-Device Verifications
- **Zero-Overflow `16:9` Scaling:** Phaser `Scale.FIT` maintains strict `1.778` aspect ratio across all 5 tested viewports without horizontal or vertical document scrolling.
- **Mobile Controls vs. Desktop Footer Isolation:** In mobile portrait (`360×800`) and touch-enabled mobile landscape (`844×390`), `GameScene.isMobileControlsMode()` hides `ControlsGuide` cleanly so it does not collide with `#mobile-controls` D-pad and action buttons (`Undo`, `Restart`, `Pause`), while restoring `ControlsGuide` on desktop/laptop resize.
- **Live Split-World Ambient Backdrop:** On ultra-wide, portrait, and standard letterboxed viewports, `BackdropRenderer` fills the surrounding viewport seamlessly in Real World / Shadow World palettes at throttled `32ms` (`~30 FPS`) cadence during gameplay and full responsiveness on modal/state changes.
- **Touch + Keyboard Input Compatibility:** Keyboard (`Arrow` keys, `WASD`, `Z`/`U`, `R`, `H`, `Esc`/`P`), swipe gestures, on-screen D-pad, and HTML/Canvas buttons all route reliably through `InputController` and `TurnEngine`.

---

## 3. Performance Across Viewports (Level 19 Heavy Scene — Edge `158.0.4370.45`)

| Viewport | Emulation | Measured FPS | Avg Frame Time | JS Heap Used |
|---|---|---|---|---|
| `360×800` (Mobile Portrait) | Standard | `143.4 FPS` | — | `20.94 MB` |
| `844×390` (Mobile Landscape) | Standard | `144.3 FPS` | — | `24.34 MB` |
| `844×390` (Mobile Landscape) | **`4×` CPU Throttle** | **`92.8 FPS`** | **`10.78 ms`** (`0` long tasks, max `20.9 ms`) | — |
| `1024×768` (Tablet) | Standard | `144.2 FPS` | — | `19.39 MB` |
| `1366×768` (Laptop) | Standard | `144.4 FPS` | — | `23.05 MB` |
| `1920×1080` (Desktop FHD) | Standard | `144.4 FPS` | — | `18.80 MB` |

---

## 4. Honest Gaps & Platform Notes

- Firefox, macOS/iOS Safari (`webkit`), and real Android/iOS touch devices were **not tested** directly in this environment. Before final Poki platform submission sign-off on non-Chromium browsers, a manual smoke check on real iOS Safari and Android Chrome is recommended.
- On Chromium desktop and emulated mobile profiles (`msedge` `158.0.4370.45` and `chrome` `159.0.8154.34`), layout, input, visual scaling, Poki SDK hooks, and runtime stability are **verified passing**.
