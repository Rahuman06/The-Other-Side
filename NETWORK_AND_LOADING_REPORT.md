# THE OTHER SIDE — Network, Caching & Loading Report

**Project:** THE OTHER SIDE  
**Verification Date:** 2026-11-30  
**Tested Production Bundle:** `dist/` (`sw.js` cache bucket `the-other-side-1vk92cy`)

---

## 1. Bundle Payload & Asset Architecture

All game visuals (vector/procedural Canvas2D + Phaser graphics) and audio (Web Audio API synthesis) are generated client-side, eliminating external PNG, sprite-sheet, MP3/OGG, and custom web-font downloads during gameplay.

| Asset File | Raw Size | Transfer (Gzip) | Caching Strategy |
|---|---|---|---|
| `dist/index.html` | `8,089 B` | — | Network-first with SW cache fallback |
| `dist/sw.js` | `2,093 B` | — | Browser SW script update check |
| `dist/assets/index-Dhaw1NA3.js` | `380,016 B` | `88.51 kB` | Content-hashed immutable cache-first |
| `dist/assets/phaser-0YPJO2g1.js` | `1,481,766 B` | `339.84 kB` | Content-hashed immutable cache-first |
| **Total Compressed First-Load JS** | `1,861,782 B` raw | **`~428.35 kB` gzip** | Vendor chunk (`phaser`) split from app bundle (`index`) |

---

## 2. Measured Loading Performance (Chrome `159.0.8154.34` on `dist/`)

Measured via `network_probe.mjs` against `vite preview --outDir dist`:

| Scenario | Condition | Measured Timing | Result |
|---|---|---|---|
| **Cold Boot (Slow 3G)** | `75 KB/s` down, `30 KB/s` up, `300 ms` RTT | `domContentLoaded`: **`6,419 ms`** (`6.42 s`) / First Scene Active: **`7,414 ms`** (`7.41 s`) | **PASSED** |
| **Warm Reload (100% Offline)** | `context.setOffline(true)` after SW precache | Reload to Active Scene: **`535 ms`** (`0` page errors) | **PASSED** |
| **Unthrottled Local (`?level=1`)** | Direct scene boot | `GameScene` Active: **`761 ms`** | **PASSED** |

---

## 3. Service Worker & Offline Resilience (`dist/sw.js`)

Verified in live browser testing (`network_probe.mjs` + `tests/browser/exit-and-network.spec.ts`):

- **Precache Bucket:** `the-other-side-1vk92cy` (`activeState: "activated"`).
- **Precached Entries:** `["/", "/index.html", "/assets/phaser-0YPJO2g1.js", "/assets/index-Dhaw1NA3.js"]`.
- **Stale Cache Eviction:** On `activate`, any older `the-other-side-*` cache bucket is automatically deleted.
- **Navigation Resilience:** HTML navigation uses network-first (so new releases roll out immediately) with automatic fallback to cached `./index.html` offline (`ignoreSearch: true, ignoreVary: true`, preserving `/?level=N` offline support).
- **Offline Gameplay Continuity (`exit-and-network.spec.ts`):** Going offline mid-session after SW activation still allows solving levels and reloading cleanly with zero network errors.
- **Failed Asset Retry UI (`PreloadScene`):** Verified via aborted request simulation (`?testFailAsset`) — displays Retry UI cleanly without double scene initialization, and recovers into `CinematicIntroScene` / `MenuScene` on `Enter`.

---

## 4. Poki Network Readiness (`dist-poki/`)

- Poki HTML injects `<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>` only in Poki builds (`dist-poki/index.html`, `8,164 B`).
- `PokiIntegration.ts` gracefully handles missing/blocked Poki SDK script so offline or restricted environments never soft-lock gameplay or fail boot.

---

## 5. Live GitHub Pages Production Verification

Verified in headless Google Chrome (`159.0.8154.34`) against the pushed `gh-pages` deployment (`ac3b094`) at `https://rahuman06.github.io/The-Other-Side/`:

- **HTTP Response:** `200 OK`
- **Served Application Chunk:** `./assets/index-Dhaw1NA3.js` (`200 OK`) and `./assets/phaser-0YPJO2g1.js` (`200 OK`)
- **Rendering & Gameplay Verification:** Intro skip -> `MenuScene` clean (`screenshots/live-gh-pages-menu.png`), `1280×720` (`16:9`) canvas verified, Level 1 solved in 4 moves -> `WinModal` visible (`screenshots/live-gh-pages-win.png`)
- **Runtime Errors:** `0` `pageerror`s, `0` console errors
