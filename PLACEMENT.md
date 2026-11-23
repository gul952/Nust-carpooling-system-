# Update 3: placement guide (branch `redesign`)

This bundle holds **only the files that changed since update 2**: 36 to replace, 26 new (12 of them pictures), none to delete. Everything sits at its real path inside the zip. There are **no changes to `package.json` or `package-lock.json`** this time.

> **Do not follow the "design note"** and **do not run `next upgrade`.** The build prints an upgrade advisory the first time; running the same build again carries on. Nothing in this update depends on either.

## 0. What this update does

**Your 6 feedback items**
1. The circled "Popular places" block is gone.
2. Location now has two buttons: **Choose a sector** and **Custom place**. Custom place is ONE box that takes a place name *or* coordinates (`33.6425, 72.9930`), plus **Use my current location** and a draggable pin on the map.
3. **Other sectors** and **campus places** are no longer free text. Type and it offers the closest listed places (ignoring case, spaces and punctuation, so `G13/1` finds G-13/1; Enter takes the first). Text that is not added blocks saving with a clear message.
4. The NUST list is hidden. It appears only after pressing **Browse the list**.
5. Trips are numbered: "Trip 2 · Regular commute · Mon, Wed to NUST 8:00 AM" in the Matches and My trips pickers.
6. New public page **/how-it-works** with 12 annotated pictures of the real site, from creating an account to a confirmed carpool, with numbered notes, FAQ and Get started / Log in buttons. The landing page links to it.

**Matching improvements you approved** (all but the routing API)
- Lower coverage floor (0.7 to 0.6). A match covering under half of the trips you need says **"Only part of the trips you need"** and is never under "Suggested for you".
- Fare near-miss: ranges up to **Rs 50** apart still match, with the wording "Fare ranges are close but do not overlap".
- Requests nobody answers for **7 days** expire (done when the student next opens the app, no scheduler). One trip may have at most **5 open requests it sent**; a sixth says so.
- Typed places snap to the known list (feedback item 3).
- **Weights from a ranking** are built into the scoring engine and tested (see §5 for what is not switched on).

## 1. Order matters: database first

`prisma/schema.prisma` now has four new `Student` columns. Vercel regenerates the Prisma client from it, and the new client **selects those columns**, so they must exist before the preview builds and is opened. The migration only **adds columns**, uses `IF NOT EXISTS`, is safe to run twice, and the old site keeps working after it.

Pick ONE:
- **Neon SQL Editor (quickest):** open `prisma/migrations/20261122120000_match_priorities_and_alerts/migration.sql`, paste, run.
- **Workflow:** after pushing, run **DB · Deploy (migrate + seed)** on the `redesign` branch.

## 2. Putting the files on GitHub

1. Be on the **`redesign`** branch.
2. Unzip. For each folder (`src`, `docs`, `prisma`, `tests`, `e2e`, `public`) use **Add file → Upload files** and drag the files in. GitHub keeps the folder path; an existing file is just replaced.
3. The root files `DECISIONS.md` and `PROGRESS.md` go in the repo root the same way.
4. **Pictures:** `public/guide/` holds 12 `.png` files. Drag them in like any other file (GitHub accepts binary uploads in the same dialog). The page does not work without them.
5. Commit to `redesign`. Vercel builds the preview. Production (`main`) is untouched.

## 3. Files to REPLACE (already in the repo)

| File | What changed |
| --- | --- |
| `DECISIONS.md` | decisions 143 to 149 added |
| `PROGRESS.md` | round 3 status (what is and is not done) |
| `docs/MATCHING.md` | new rules (floor, partial, fare tolerance, snapping, weights) |
| `docs/REQUESTS.md` | expiry and cap |
| `docs/TESTING.md` | test-account percentages updated |
| `e2e/README.md` | how to refresh the guide pictures |
| `e2e/matching.spec.ts` | rider1 now sees 2 strong + 1 good |
| `prisma/schema.prisma` | 4 new Student columns (see §1) |
| `src/app/(app)/matches/page.tsx` | trip numbers in the trip switcher |
| `src/app/(app)/requests/page.tsx` | says requests expire after 7 days |
| `src/app/(app)/trips/LocationsForm.tsx` | Choose a sector / Custom place, snapping pickers |
| `src/app/(app)/trips/page.tsx` | trip numbers |
| `src/app/page.tsx` | link to the guide |
| `src/components/MatchCard.tsx` | "Only part of the trips you need" row |
| `src/components/PlaceSearch.tsx` | one box: place or coordinates; Popular places removed |
| `src/components/PublicHeader.tsx` | How it works links to /how-it-works |
| `src/lib/dashboard/summary.ts` | expiry sweep |
| `src/lib/matching/adapter.ts` | matching engine |
| `src/lib/matching/cards.ts` | matching engine |
| `src/lib/matching/eligibility.ts` | matching engine |
| `src/lib/matching/pair.properties.test.ts` | matching engine |
| `src/lib/matching/pair.ts` | matching engine |
| `src/lib/matching/properties.test.ts` | matching engine |
| `src/lib/matching/requests.ts` | matching engine |
| `src/lib/matching/reveal.ts` | matching engine |
| `src/lib/matching/score.ts` | matching engine |
| `src/lib/matching/service.ts` | matching engine |
| `src/lib/matching/tuning.ts` | matching engine |
| `src/lib/matching/types.ts` | matching engine |
| `src/lib/place-search.ts` | source COORDS |
| `src/lib/profile/service.ts` | expiry sweep |
| `src/lib/trips/locations-form.ts` | custom place with a label is saved as CUSTOM |
| `src/lib/trips/locations.ts` | message wording |
| `tests/integration/audit-fixes.test.ts` | tests |
| `tests/integration/scenarios-matching.test.ts` | tests |
| `tests/integration/test-accounts.test.ts` | tests |

## 4. NEW files

| File | What it is |
| --- | --- |
| `e2e/capture-guide.spec.ts` |  |
| `e2e/guide.spec.ts` |  |
| `prisma/migrations/20261122120000_match_priorities_and_alerts/migration.sql` |  |
| `src/app/how-it-works/guide-content.ts` | guide page |
| `src/app/how-it-works/images.json` | guide page |
| `src/app/how-it-works/page.tsx` | guide page |
| `src/components/PlacePicker.tsx` |  |
| `src/lib/matching/expiry.ts` | matching engine |
| `src/lib/matching/priorities.test.ts` | matching engine |
| `src/lib/matching/priorities.ts` | matching engine |
| `src/lib/place-match.test.ts` |  |
| `src/lib/place-match.ts` |  |
| `src/lib/trips/label.ts` |  |
| `tests/integration/improvements.test.ts` | tests |
| `public/guide/*.png` (12 pictures) | `confirmed.png`, `locations.png`, `matches.png`, `register-account.png`, `register-details.png`, `register-scan.png`, `requests.png`, `setup.png`, `trip-new.png`, `trips.png`, `vehicle.png`, `verify.png` |

## 5. Not done yet, and why (please read)

The sandbox I build in could not download Prisma's schema engine (the network blocked `binaries.prisma.sh`), so I could **not regenerate the Prisma client** with the new columns. I did not work around that. That means these three things are **not built or tested**:
- **The screen where a student ranks what matters most** (location, time, destination, vehicle, fare) at first login and on the profile. The scoring side is finished: rank 1 to 5 maps to 35/30/20/10/5, the pair uses the average of both students' weights (so both see the same percentage), and the default order gives exactly the old scores.
- **The "New" badge** on matches that appeared since you last looked.
- **The optional email** for a strong new match.

The columns for all three (`matchPriorities`, `matchesSeenAt`, `notifyNewMatches`, `matchEmailAt`) are already in this bundle, so adding them later needs **no further database change**. Also not tested: the app running against a client generated from the new schema. Vercel does that on build; the change is four simple columns, but check the preview.

## 6. Check it (10 minutes)

1. Run the migration (§1), upload, open the Vercel preview.
2. `/how-it-works` (log out first): all 12 pictures show, numbers on the pictures match the notes.
3. Create or edit a trip → Locations: two buttons, no Popular places; type `G13/1` in Other sectors and press Enter: it adds G-13/1; the NUST list opens only with **Browse the list**; in Custom place type a place, or paste `33.6425, 72.9930`.
4. Matches and My trips: trips are numbered.
5. Test accounts (`docs/TESTING.md`): rider1 sees 2 strong and 1 good match; Iqra shows "Only part of the trips you need".
6. Requests → Sent says unanswered requests are removed after 7 days.

## 7. What was verified

On my side, against a production build: **727 unit and integration tests**, **34 browser tests** (4 more only refresh the guide pictures), typecheck, lint and formatting clean, and an automatic accessibility scan (axe) with no findings on the guide, landing, trips, matches, requests, profile and the new location form at phone and desktop width.

## 8. Honest notes

- `next build` prints a Next.js security **upgrade advisory** and stops once; running the same command again builds normally. I did not run the upgrade it suggests. `npm audit` findings are the same ones as before (see update 2); the Prisma pin stays.
- Correction to update 2: the sector list is cached for 10 minutes **on the server**, not in the browser.
- The pictures show the test accounts, so they carry test names. Re-take them with `GUIDE=1 npx playwright test e2e/capture-guide.spec.ts` (see `e2e/README.md`) whenever a screen changes.
- The place list and the 12 pictures come from the real site at this version; if you change a screen, the numbers on that picture may need updating in `src/app/how-it-works/guide-content.ts`.
