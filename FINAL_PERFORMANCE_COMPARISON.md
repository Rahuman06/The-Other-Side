# THE OTHER SIDE — Final Before-vs-After Performance Comparison

**Baseline Commit:** `43c9d8f` (`PERFORMANCE_BASELINE_REPORT.md`)  
**Optimized Build:** Final verified `dist/` & `dist-poki/` after all unit, level-solver, and 37/37 Playwright E2E regression tests passed.  
**Harness:** `perf-benchmark.mjs` (Headless Microsoft Edge via Playwright + Chrome DevTools Protocol metrics).

---

## 1. Desktop (`1440×900`, `deviceScaleFactor: 1`, Unthrottled)

| Metric | Baseline | Optimized | Delta |
| --- | --- | --- | --- |
| Cold Boot (`domcontentloaded` -> Active Scene) | `1,140.7 ms` | **`915.9 ms`** | **`-19.7%`** |
| Main Menu Avg / 1% Low FPS | `143.35` / `135.14` | **`144.02` / `140.85`** | +0.5% / +4.2% (monitor-capped) |
| Main Menu `3s` Script Time | `1,664.15 ms` | **`934.06 ms`** | **`-43.9%` CPU** |
| Main Menu JS Heap Used | `18.42 MB` | **`8.97 MB`** | **`-51.3%`** |
| Level 16 Avg / 1% Low FPS | `120.40` / `71.43` | **`144.02` / `140.85`** | **`+19.6%` / `+97.2%`** |
| Level 16 `3s` Script Time | `2,574.69 ms` | **`682.38 ms`** | **`-73.5%` CPU** |
| Level 16 JS Heap Used | `24.14 MB` | **`7.63 MB`** | **`-68.4%`** |
| Level 20 Avg / 1% Low FPS | `74.33` / `47.85` | **`143.36` / `140.85`** | **`+92.9%` / `+194.4%`** |
| Level 20 Frame Median / p99 | `13.90 ms` / `20.90 ms` | **`6.90 ms` / `7.10 ms`** | **`-50.4%` / `-66.0%`** |
| Level 20 `3s` Script Time | `2,906.45 ms` | **`1,253.62 ms`** | **`-56.9%` CPU** |
| Level 20 JS Heap Used | `12.95 MB` | **`9.18 MB`** | **`-29.1%`** |

---

## 2. Emulated Mobile (`844×390`, `deviceScaleFactor: 2`, `4×` CPU Throttle)

| Metric | Baseline | Optimized | Delta |
| --- | --- | --- | --- |
| Cold Boot (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `4,076.9 ms` | **`4,009.3 ms`** | `-1.7%` |
| Warm SW Reload (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `960.4 ms` | **`742.5 ms`** | **`-22.7%`** |
| Mobile Menu Avg / 1% Low FPS | `54.88` / `35.97` | **`95.24` / `71.43`** | **`+73.5%` / `+98.6%`** |
| Mobile Level 16 Avg / 1% Low FPS | `31.97` / `20.58` | **`130.72` / `71.43`** | **`+308.9%` / `+247.1%`** |
| Mobile Level 16 Frame p95 / p99 | `34.80 ms` / `48.60 ms` | **`13.90 ms` / `14.00 ms`** | **`-60.1%` / `-71.2%`** |
| Mobile Level 20 Avg / 1% Low FPS | `16.52` / `14.39` | **`80.97` / `48.08`** | **`+390.1%` / `+234.1%`** |
| Mobile Level 20 Frame Median / p99 | `62.40 ms` / `69.50 ms` | **`13.90 ms` / `20.80 ms`** | **`-77.7%` / `-70.1%`** |
| Mobile Level 20 Long Tasks (`>50ms` in `3s`) | `49` (`2,876.00 ms`) | **`0` (`0 ms`)** | **`-100%` eliminated** |
| Mobile Level 20 JS Heap Used | `11.80 MB` | **`9.20 MB`** | **`-22.0%`** |
| L20 6-Cycle Restart/Modal Heap Endurance | `6.94 -> 8.04 MB` | `6.90 -> 8.13 MB` | Stable (~8.1 MB) |

---

## 3. Regression & Platform Coverage Status
- **TypeScript (`npm run typecheck`):** Passed (`0` errors).
- **ESLint (`npm run lint`):** Passed (`0` errors; 16 pre-existing warnings).
- **All 20 Level Solutions (`npm run validate:levels`):** Passed (`20/20` BFS-solved & trace-verified).
- **Vitest Suite (`npm test -- --no-coverage`):** Passed (`40` files / `291` tests).
- **Playwright E2E Suite (`npx playwright test --workers=1`):** Passed (`37/37` tests across cinematics, 20-level progression, exits, hints, audio, modals, offline SW, retry, and 13 viewports).
- **Physical Android / iOS Devices (including Redmi 13 5G):** **NOT TESTED** locally.
