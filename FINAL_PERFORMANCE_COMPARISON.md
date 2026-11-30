# THE OTHER SIDE — Final Before-vs-After Performance Comparison

**Baseline Commit:** `43c9d8f` (`PERFORMANCE_BASELINE_REPORT.md`)  
**Optimized Build:** Final verified `dist/` & `dist-poki/` after all unit, level-solver, and 37/37 Playwright E2E regression tests passed (including deep real-mobile GPU/compositor optimizations).  
**Harness:** `perf-benchmark.mjs` (Headless Microsoft Edge via Playwright + Chrome DevTools Protocol metrics).

---

## 1. Desktop (`1440×900`, `deviceScaleFactor: 1`, Unthrottled)

| Metric | Baseline | Final Optimized | Delta |
| --- | --- | --- | --- |
| Cold Boot (`domcontentloaded` -> Active Scene) | `1,140.7 ms` | **`892.2 ms`** | **`-21.8%`** |
| Main Menu Avg / 1% Low FPS | `143.35` / `135.14` | **`144.00` / `138.89`** | Monitor-capped |
| Main Menu `3s` Script Time | `1,664.15 ms` | **`922.47 ms`** | **`-44.6%` CPU** |
| Main Menu JS Heap Used | `18.42 MB` | **`7.06 MB`** | **`-61.7%`** |
| Level 16 Avg / 1% Low FPS | `120.40` / `71.43` | **`143.35` / `140.85`** | **`+19.1%` / `+97.2%`** |
| Level 16 `3s` Script Time | `2,574.69 ms` | **`422.44 ms`** | **`-83.6%` CPU** |
| Level 16 JS Heap Used | `24.14 MB` | **`9.63 MB`** | **`-60.1%`** |
| Level 20 Avg / 1% Low FPS | `74.33` / `47.85` | **`144.02` / `140.85`** | **`+93.8%` / `+194.4%`** |
| Level 20 Frame Median / p99 | `13.90 ms` / `20.90 ms` | **`6.90 ms` / `7.10 ms`** | **`-50.4%` / `-66.0%`** |
| Level 20 `3s` Script Time | `2,906.45 ms` | **`1,060.87 ms`** | **`-63.5%` CPU** |
| Level 20 JS Heap Used | `12.95 MB` | **`11.17 MB`** | **`-13.7%`** |

---

## 2. Emulated Mobile (`844×390`, `deviceScaleFactor: 2`, `hasTouch: true`, `4×` CPU Throttle)

| Metric | Baseline | Final Optimized | Delta |
| --- | --- | --- | --- |
| Cold Boot (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `4,076.9 ms` | **`3,979.0 ms`** | `-2.4%` |
| Warm SW Reload (`1.5 Mbps`, `250 ms` RTT, `4×` CPU) | `960.4 ms` | **`743.0 ms`** | **`-22.6%`** |
| Mobile Menu Avg / 1% Low FPS | `54.88` / `35.97` | **`110.09` / `71.43`** | **`+100.6%` / `+98.6%`** |
| Mobile Level 16 Avg / 1% Low FPS | `31.97` / `20.58` | **`142.35` / `140.85`** | **`+345.3%` / `+584.4%`** |
| Mobile Level 16 Frame p95 / p99 | `34.80 ms` / `48.60 ms` | **`7.10 ms` / `7.10 ms`** | **`-79.6%` / `-85.4%`** |
| Mobile Level 20 Avg / 1% Low FPS | `16.52` / `14.39` | **`100.12` / `70.92`** | **`+506.1%` / `+392.8%`** |
| Mobile Level 20 Frame Median / p99 | `62.40 ms` / `69.50 ms` | **`7.00 ms` / `14.10 ms`** | **`-88.8%` / `-79.7%`** |
| Mobile Level 20 Long Tasks (`>50ms` in `3s`) | `49` (`2,876.00 ms`) | **`0` (`0 ms`)** | **`-100%` eliminated** |
| Mobile Level 20 JS Heap Used | `11.80 MB` | **`11.01 MB`** | **`-6.7%`** |
| L20 6-Cycle Restart/Modal Heap Endurance | `6.94 -> 8.04 MB` | `6.92 -> 8.12 MB` | Bounded (~8.1 MB) |

---

## 3. Regression & Platform Coverage Status
- **TypeScript (`npm run typecheck`):** Passed (`0` errors).
- **ESLint (`npm run lint`):** Passed (`0` errors; 16 pre-existing warnings).
- **All 20 Level Solutions (`npm run validate:levels`):** Passed (`20/20` BFS-solved & trace-verified).
- **Vitest Suite (`npm test -- --no-coverage`):** Passed (`40` files / `291` tests).
- **Playwright E2E Suite (`npx playwright test --workers=1`):** Passed (`37/37` tests).
- **Physical Android / iOS Devices:** **NOT TESTED** locally.
