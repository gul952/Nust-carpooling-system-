# Performance and accessibility

All figures were measured on **15 December 2026** with **Lighthouse 13.8.0** (command line) in headless **Chrome 158**, all four categories. Mobile uses Lighthouse's default profile (simulated slow 4G, 4× CPU slowdown); desktop uses `--preset=desktop`. Every page was run **three times** and the **median** is reported (the three performance scores are shown in brackets).

## 1. Live site (final deployed version)

Target: https://nust-carpooling-system-dbzr.vercel.app, the production deployment after pull requests #7 to #9 (last rate limits, step sidebar, final UX pass), measured on the evening of 15 December. An earlier run the same afternoon on commit `ded93db` gave desktop 96 to 97 and mobile 79 to 81. The small drop is within run-to-run noise plus the extra sidebar and menu-count code; no improvement or regression is claimed from it.

| Page               | Device  | Performance (3 runs) | Accessibility | Best Practices | SEO | Total blocking time (ms) | Largest Contentful Paint |
| ------------------ | ------- | -------------------- | ------------- | -------------- | --- | ------------------------ | ------------------------ |
| `/`                | Mobile  | 79 (79, 76, 79)      | 100           | 100            | 100 | 959                      | 0.93 s                   |
| `/`                | Desktop | 96 (97, 96, 91)      | 100           | 100            | 100 | 172                      | 0.25 s                   |
| `/how-it-works`    | Mobile  | 78 (78, 75, 81)      | 100           | 100            | 100 | 997                      | 1.05 s                   |
| `/how-it-works`    | Desktop | 95 (97, 95, 92)      | 100           | 100            | 100 | 183                      | 0.43 s                   |
| `/login`           | Mobile  | 77 (77, 77, 74)      | 100           | 100            | 100 | 1081                     | 0.93 s                   |
| `/login`           | Desktop | 92 (97, 92, 91)      | 100           | 100            | 100 | 231                      | 0.25 s                   |
| `/register`        | Mobile  | 77 (78, 77, 76)      | 100           | 100            | 100 | 1115                     | 0.92 s                   |
| `/register`        | Desktop | 96 (96, 97, 91)      | 100           | 100            | 100 | 170                      | 0.27 s                   |
| `/forgot-password` | Mobile  | 79 (75, 79, 80)      | 100           | 100            | 100 | 904                      | 0.90 s                   |
| `/forgot-password` | Desktop | 91 (91, 97, 91)      | 100           | 100            | 100 | 234                      | 0.26 s                   |

**Summary:** desktop performance **91 to 96**, mobile performance **77 to 79**; Accessibility, Best Practices and SEO **100** on all five public pages on both devices. Cumulative Layout Shift is 0 everywhere.

## 2. Before and after the improvements (same machine)

To check the improvement claims, the final code (`ded93db`) was compared with the same code with the two map changes reverted (`public/nust-map.svg` and `src/components/stage/MapStage.tsx` as they were before pull request #3). Both were built with `next build` and served locally with `next start` on the same machine, one at a time, three runs per page. An earlier "before" build of the original commit (Next.js 16.4.1) could not be used because Next.js now refuses to build that version ("affected by a known security vulnerability").

| Page               | Device  | Performance before → after | Total blocking time (ms) before → after | Page weight (KB) before → after |
| ------------------ | ------- | -------------------------- | --------------------------------------- | ------------------------------- |
| `/`                | Mobile  | 79 → 81                    | 942 → 802                               | 700 → 620                       |
| `/how-it-works`    | Mobile  | 79 → 80                    | 896 → 877                               | 817 → 751                       |
| `/login`           | Mobile  | 80 → 81                    | 895 → 800                               | 695 → 629                       |
| `/register`        | Mobile  | 80 → 81                    | 868 → 781                               | 685 → 634                       |
| `/forgot-password` | Mobile  | 80 → 81                    | 884 → 805                               | 695 → 629                       |
| `/`                | Desktop | 96 → 97                    | 176 → 145                               | 700 → 620                       |
| `/how-it-works`    | Desktop | 94 → 97                    | 192 → 154                               | 757 → 691                       |
| `/login`           | Desktop | 96 → 96                    | 165 → 166                               | 711 → 631                       |
| `/register`        | Desktop | 97 → 97                    | 147 → 143                               | 700 → 635                       |
| `/forgot-password` | Desktop | 96 → 98                    | 168 → 134                               | 711 → 630                       |

**Reading the results honestly:**

- **Page weight fell on every page, by 50 to 80 KB** (for example `/` 700 → 620 KB). This comes from the optimised map image.
- **Mobile total blocking time fell by 80 to 140 ms on four of the five pages** (`/`, `/login`, `/register`, `/forgot-password`). On `/how-it-works` the change (19 ms) is within run-to-run noise.
- **Scores:** mobile performance rose by 1 or 2 points and desktop by 0 to 3 points. Single runs of the same page varied by up to 5 points (for example 98, 93 and 96), so differences this small are within run-to-run noise and **no score improvement is claimed**.
- Accessibility, Best Practices and SEO were already 100 before and stay 100.

## 3. Improvements made

| #   | Change                                                                                                                                                                                                                                                                                | Files                                     | Evidence                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------- |
| 1   | **Optimised the map image.** The decorative campus map (`public/nust-map.svg`) went from 1.5 MB to 1.25 MB through SVGO (coordinates to one decimal, redundant markup removed). The difference is invisible at the size it is shown.                                                  | `public/nust-map.svg`                     | 50 to 80 KB less transferred on every page (table above) |
| 2   | **Deferred the map until the page is ready.** The map is decoration behind a blurred sheet, so `MapStage` mounts it only after the browser is idle (or after 2 s at most), with `decoding="async"` and `fetchPriority="low"`. Page text, forms and buttons no longer compete with it. | `src/components/stage/MapStage.tsx`       | Mobile blocking time 80 to 140 ms lower on four pages    |
| 3   | **Search and sharing metadata.** `robots.txt` (public pages indexable; API, dashboard, trips, matches, requests, profile and admin excluded) and Open Graph / Twitter card tags.                                                                                                      | `src/app/robots.ts`, `src/app/layout.tsx` | SEO stays 100; no score change expected or claimed       |

Considered and rejected after measuring: converting the How-it-works screenshots to WebP (the files came out larger).

## 4. In plain language

- **Desktop is fast (91 to 96):** the page is readable in about a quarter of a second.
- **Mobile is "needs improvement" (77 to 79)** for one reason: about 0.9 to 1.1 s of total blocking time on a throttled phone. Text appears quickly (first paint about 0.9 s on the live site) but the main thread is then busy running React and Next.js code and the animated map, so taps could feel slightly delayed.
- **Accessibility 100** means Lighthouse found no missing labels, contrast failures or missing alt text. Automated checks cover only part of accessibility; keyboard use and form messages are also exercised by the browser tests.

## 5. Remaining opportunities

- Cut main-thread work on mobile: load the map and its animated cars as a separate chunk, or replace SVG `animateMotion` with CSS transforms.
- Lighthouse reports some unused and legacy JavaScript on every page; a modern-only browser target would trim the second.

## 6. How to repeat

```bash
npm i -g lighthouse
lighthouse https://nust-carpooling-system-dbzr.vercel.app/ --view                     # mobile
lighthouse https://nust-carpooling-system-dbzr.vercel.app/ --preset=desktop --view    # desktop
```

Run each of `/`, `/how-it-works`, `/login`, `/register` and `/forgot-password` three times and keep the median. In Chrome DevTools: F12 → Lighthouse → choose Mobile or Desktop → Analyze page load (Incognito, extensions off).
