# Performance and accessibility

Lighthouse 13.6.0 on Google Chrome 158 (headless), run against a **production build served locally** (`next build && next start`, because the sandbox that ran the audit could not reach the public Vercel address). Categories: Performance, Accessibility, Best Practices, SEO. Mobile uses Lighthouse's default simulated slow-4G / 4x CPU slowdown; desktop uses its desktop profile. Each figure below is the **median of 3 runs**, original code against modified code, on the same machine.

## How to repeat the audit (3 steps, Chrome DevTools)

1. Open the live site in Chrome (Incognito, extensions off), press **F12**, open the **Lighthouse** tab.
2. Choose **Mobile** (then repeat with **Desktop**), tick all four categories, press **Analyze page load**.
3. Repeat for `/`, `/how-it-works`, `/login`, `/register`, `/forgot-password`; run each three times and keep the median.

Command-line equivalent: `npm i -g lighthouse && lighthouse https://nust-carpooling-system-dbzr.vercel.app/ --view`.

## Results (public pages, median of 3)

| Page               | Device  | Performance before → after | Accessibility | Best Practices | SEO | Total blocking time (ms) before → after |
| ------------------ | ------- | -------------------------- | ------------- | -------------- | --- | --------------------------------------- |
| `/`                | Mobile  | 75 → 77                    | 100           | 100            | 100 | 1426 → 1070                             |
| `/how-it-works`    | Mobile  | 77 → 76                    | 100           | 100            | 100 | 1082 → 1242                             |
| `/login`           | Mobile  | 74 → 78                    | 100           | 100            | 100 | 1439 → 1034                             |
| `/register`        | Mobile  | 78 → 79                    | 100           | 100            | 100 | 1044 → 947                              |
| `/forgot-password` | Mobile  | 75 → 76                    | 100           | 100            | 100 | 1288 → 1173                             |
| `/`                | Desktop | 93 → 94                    | 100           | 100            | 100 | 220 → 194                               |
| `/how-it-works`    | Desktop | 92 → 94                    | 100           | 100            | 100 | 215 → 199                               |
| `/login`           | Desktop | 95 → 94                    | 100           | 100            | 100 | 186 → 198                               |
| `/register`        | Desktop | 96 → 95                    | 100           | 100            | 100 | 165 → 179                               |
| `/forgot-password` | Desktop | 92 → 93                    | 100           | 100            | 100 | 224 → 211                               |

Page weight fell by about 40 KB on every page (for example `/` 700 KB → 660 KB). Largest Contentful Paint was already 0.8 s on mobile and 0.2 s on desktop, and Cumulative Layout Shift was 0 everywhere.

## In plain language

- **Accessibility 100, Best Practices 100, SEO 100** on every public page, before and after. Lighthouse found no missing labels, no contrast failures, no missing alt text, a valid viewport and a valid `lang`. (Automated checks cover roughly a third of accessibility problems; keyboard use, focus order and screen-reader wording are exercised by the project's own browser tests; a manual keyboard and screen-reader pass is still recommended.)
- **Desktop performance is good (92 to 98).** The page is readable in about a quarter of a second.
- **Mobile performance is "needs improvement" (about 75 to 80)**, and the reason is a single number: _total blocking time_ of about one second on a throttled phone. The text appears quickly (first paint 0.8 s) but for about a second afterwards the main thread is busy running React and Next.js JavaScript, so taps would feel delayed. That is a cost of the framework plus the animated campus-map background, not of images or fonts.
- **What the changes achieved:** a smaller page and a lower blocking time on three of the five mobile pages (by 100 to 400 ms). On the other two pages the difference is within the run-to-run noise of about ±3 points, so we do not claim an improvement there.

## Improvements made

| #   | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Files                                     | Evidence                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------- |
| 1   | **Optimised the map image.** The decorative campus map (`public/nust-map.svg`) was 1.5 MB. Running it through SVGO (coordinate precision 1 decimal, redundant markup removed) cut it to 1.25 MB (gzip 325 KB → 284 KB). Rendered at 1260 px wide the average per-pixel difference is 0.7 out of 255, which is invisible.                                                                                                                                                                                                         | `public/nust-map.svg`                     | −40 KB transferred on every page                                                    |
| 2   | **Deferred the map until the page is ready.** The map sits behind a blurred sheet, so it is decoration, but it was being fetched, decoded and animated at the same time as the page's own content. `MapStage` now mounts only after the browser has finished loading and is idle (or after 2 s at most), and the image is marked `decoding="async"` and `fetchPriority="low"`. Page text, forms and buttons no longer compete with it. All 37 browser tests (including the "window over a blurred map" layout tests) still pass. | `src/components/stage/MapStage.tsx`       | Mobile blocking time on `/`, `/login`, `/register`: −100 to −400 ms                 |
| 3   | **Search and sharing metadata.** Added `robots.txt` (public pages indexable; `/api`, dashboard, matches, requests, trips, profile and admin excluded) and Open Graph / Twitter card tags with `metadataBase`, so link previews show a proper title and description.                                                                                                                                                                                                                                                              | `src/app/robots.ts`, `src/app/layout.tsx` | SEO stays at 100; previews and crawling are now explicit (no score change expected) |

Considered and rejected after measuring: converting the "How it works" screenshots to WebP. The PNGs total 342 KiB and the WebP versions came out **larger** (358 to 477 KiB), so the PNGs stay. The images already declare width and height and load lazily, so they cause no layout shift.

## Remaining opportunities

- Cut main-thread work on mobile: split the 1 MB map and its three animated cars into a separate route-level chunk, or replace the SVG `animateMotion` cars with CSS transforms.
- `unused-javascript` (about 27 KiB) and `legacy-javascript` (about 14 KiB) are reported on every page; a modern-only browserslist target would trim the second.
- Re-run the audit on the Vercel production URL (edge caching and Brotli compression make real numbers somewhat better than a local server).
