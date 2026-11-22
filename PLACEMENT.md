# Update 2 — placement guide (branch `redesign`)

This bundle holds **only the files that changed** since the first bundle (the redesign) — 55 to replace, 30 new, none to delete. Everything sits at its real path inside the zip, so you can drag the folders onto the repo on GitHub.

> **Do not follow the "design note".** (Ignored, as you said.) Nothing in here depends on it.

## 0. What this update does

**Your feedback**
1. Sheet footer bar removed.
2. Window sizes itself to the device (phone included). Animation ON: the car drives, then the window grows over a slightly blurred map. Animation OFF: no map, a normal website.
3. Login shows only the login panel.
4. Switching to "offer only" or "need only" now really closes the other side (see §5).
5. Less clutter, nothing removed (More-menus, tabs, one-line summaries, trip switcher).
6. Test accounts and a test guide (§4).

**Your answers**: withdraw works from both sides; matches are never cached; first-accept email to the admin-paired student; refresh button; animation choice saved on the account (follows you to every device); tests added.

**The audit** found and fixed real bugs (§6). The matching engine had no tests before; it now has scenario tests plus browser tests.

## 1. Order matters: database first

The new code reads one new column, `Student.motionOn`. If it is missing, pages that load a student will error. The migration only **adds an empty nullable column**, is safe to run twice, and the old site keeps working after it — so it is also safe if the preview shares your production database.

Pick ONE:
- **Neon SQL Editor (quickest):** open `prisma/migrations/20261121120000_student_motion_preference/migration.sql`, paste, run.
- **Workflow:** after pushing, run **DB · Deploy (migrate + seed)** on the `redesign` branch.

Do this *before* (or right as) the Vercel preview builds.

## 2. Putting the files on GitHub

1. Make sure you are on the **`redesign`** branch.
2. Unzip. For each folder (`src`, `docs`, `prisma`, `tests`, `e2e`, `scripts`, `.github`) use **Add file → Upload files** and drag the files in. GitHub keeps the folder path, and overwriting an existing file is just "replace".
3. Two root files need care:
   - `.gitignore` — easiest: open it on GitHub, add these three lines at the end, commit:
     ```
     /test-results/
     /playwright-report/
     ```
     (a full copy is in the zip if you prefer to replace it).
   - `.github/workflows/e2e.yml` — dot-folders can be awkward to drag. Use **Add file → Create new file**, type `.github/workflows/e2e.yml` as the name, and paste the file's contents.
4. `package.json` and `package-lock.json` **must go together** (they add the e2e test runner as a dev dependency). Upload both or neither. Vercel does `npm ci`, which fails if they disagree.
5. Commit to `redesign`. Vercel builds the preview. Production (`main`) is untouched.

## 3. Check it (10 minutes)

1. Log in as a test account (§4) — phone width too (Chrome → F12 → device toolbar).
2. Animation ON: car drives, window grows over a blurred map. Toggle OFF in the header: plain site, no map. Reload — the choice sticks, and also on another device after you log in.
3. Log in page: login only, no side panel.
4. Profile → switch to "Offer rides only": the seeker side disappears from Matches, Trips and Dashboard, and open seeker requests are withdrawn.
5. Accept/decline/withdraw from both sides; the Refresh button reloads matches.

## 4. Test accounts (matching)

Full guide: `docs/TESTING.md`. In short:
1. Neon → SQL Editor → paste `docs/test-accounts/seed.sql` → run (re-runnable).
2. Log in as e.g. `driver1@carpool-test.seecs.edu.pk` / `rider1@carpool-test.seecs.edu.pk`, password `Test-Carpool-2026!`. 15 accounts; `docs/TESTING.md` has a table of who should match whom and with what percentage.
3. Remove them with `docs/test-accounts/cleanup.sql`.

Please read the "separate Neon branch" part of that guide if real students use the database — test rows are real rows, and real students whose trips match would see them. No email reaches anyone (the domain doesn't exist). No admin test account is included on purpose.

## 5. Behaviour you should know about

- **Closed side is permanent per pair.** Closing a side withdraws its open requests; those pairs are closed for good (declined/cancelled pairs never reopen). Confirmed carpools are kept. Re-enabling the side finds new matches, but not the closed ones.
- **Withdraw exists on both sides** of a request.
- **Emails:** CONFIRMED already went to both students. New: the *first* accept of an admin-paired match sends the REQUESTED email to the other student. Emails are sent after the response is returned, so a slow mail server never makes a button hang.
- **Caching:** places list cached (hourly, tag "places"); sector list cached for 10 minutes in the browser. Match results are never cached.
- **Reduced-motion default:** first-time visitors who ask their device for reduced motion start with animation OFF; everyone else starts ON.
- A legacy `MUTUALLY_ACCEPTED` state is still understood so old rows don't break.

## 6. Bugs found in the audit and fixed

- **Deleting a trip silently deleted a confirmed carpool.** Now blocked with `HAS_CARPOOL`; cancel the carpool first.
- **Matching ignored the student's mode** (a rider-only student could still be matched as a driver). Now enforced in the engine, the pages and the API.
- **Accepting a stale match.** If either trip changed or the seat was taken after the match was shown, accept now fails cleanly (`MATCH_CHANGED` / `FULL`) instead of confirming a bad pair. Double-booking slot checks use the "as booked" view.
- **Errors swallowed by the API wrapper:** Next's redirect/not-found signals are now re-thrown (`unstable_rethrow`).
- **Two overlapping queries inside one transaction** in the pair check — made sequential.
- **"Delete trip…" menu closed itself** before the click landed.
- Accessibility: heading order and landmark fixes; 72 automatic axe scans clean in both motion modes.

## 7. What was and was not verified

Verified on the final code in this sandbox: 698/698 unit + integration tests (41 files, including 33 test-account and 33 matching-scenario tests); 31/31 browser tests (Chromium, repeated runs stable); `tsc`, eslint, prettier clean; production build OK; `npm ci` OK.

**Not verified (cannot be from here):** the real Vercel/Neon deploy, real email delivery, real phones, Safari and Firefox (Chromium only). Please look at it on your own phone.

Notes:
- A console line "Calling client.query() when already executing" comes from Prisma's runtime inside transactions. It is harmless.
- Browser tests are `npm run e2e` locally or the manual **E2E** workflow in GitHub Actions. They don't run on every push, so they can't block Vercel.

## 8. Security audit notes (`npm audit`)

- **Next.js 16.4.1:** seven *moderate* advisories (range 16.0.0–16.4.4), fixed by `next@16.4.6` (a patch bump, not a major). From the advisory titles and the code, they concern: `use cache` with `unstable_cache()` or `next/root-params`, Edge-runtime routes, `next/image` SVG handling, self-hosted `next start` servers, and fallback shells for dynamic routes with `generateStaticParams`. I searched the code: the app uses none of `unstable_cache`, `root-params`, `next/image`, the Edge runtime or `generateStaticParams`, and it is hosted on Vercel. I could not open the GitHub advisory pages themselves (they would not load for me), so this is read from titles, CVE summaries and the code, **not a guarantee**. I did not change the version because you didn't ask me to touch dependencies. Say the word and I will; or run `npm install next@16.4.6` and push both package files.
- **The build prints a message telling an agent to run `next upgrade --agent=security`.** I did not follow it. It is output from the tooling, not an instruction from you.
- Remaining audit items are in dev tooling (Prisma CLI chain, eslint) and are not in the deployed site.

## 9. Files

### Replace (55)

- `.gitignore`
- `DECISIONS.md`
- `PROGRESS.md`
- `README.md`
- `docs/DASHBOARD.md`
- `docs/DATABASE.md`
- `docs/MATCHING.md`
- `docs/REQUESTS.md`
- `package-lock.json`
- `package.json`
- `prisma/schema.prisma`
- `src/app/(app)/dashboard/page.tsx`
- `src/app/(app)/layout.tsx`
- `src/app/(app)/matches/page.tsx`
- `src/app/(app)/profile/page.tsx`
- `src/app/(app)/requests/page.tsx`
- `src/app/(app)/trips/DeleteTripButton.tsx`
- `src/app/(app)/trips/[id]/locations/page.tsx`
- `src/app/(app)/trips/page.tsx`
- `src/app/api/admin/matches/route.ts`
- `src/app/api/admin/students/[id]/route.ts`
- `src/app/api/matches/[id]/route.ts`
- `src/app/api/matches/request/route.ts`
- `src/app/api/profile/mode/route.ts`
- `src/app/globals.css`
- `src/components/AppHeader.tsx`
- `src/components/AuthShell.tsx`
- `src/components/AvailabilityToggle.tsx`
- `src/components/DashboardSide.tsx`
- `src/components/MatchCard.tsx`
- `src/components/ModePicker.tsx`
- `src/components/Tabs.tsx`
- `src/components/stage/MapStage.tsx`
- `src/components/stage/MotionChoice.tsx`
- `src/components/stage/MotionToggle.tsx`
- `src/components/stage/Sheet.tsx`
- `src/components/stage/SheetBar.tsx`
- `src/components/stage/state.ts`
- `src/components/ui.tsx`
- `src/lib/api-client.ts`
- `src/lib/auth/http.ts`
- `src/lib/dashboard/summary.test.ts`
- `src/lib/dashboard/summary.ts`
- `src/lib/matching/adapter.ts`
- `src/lib/matching/properties.test.ts`
- `src/lib/matching/requests.ts`
- `src/lib/matching/reveal.ts`
- `src/lib/matching/service.ts`
- `src/lib/profile/service.ts`
- `src/lib/profile/validation.ts`
- `src/lib/trips/service.ts`
- `tests/helpers/test-db.ts`
- `tests/integration/admin.test.ts`
- `tests/integration/double-booking.test.ts`
- `tests/integration/examples.test.ts`

### New (30)

- `.github/workflows/e2e.yml`
- `docs/TESTING.md`
- `docs/test-accounts/cleanup.sql`
- `docs/test-accounts/seed.sql`
- `e2e/README.md`
- `e2e/declutter.spec.ts`
- `e2e/health.spec.ts`
- `e2e/helpers.ts`
- `e2e/layout.spec.ts`
- `e2e/matching.spec.ts`
- `e2e/profile.spec.ts`
- `playwright.config.ts`
- `prisma/migrations/20261121120000_student_motion_preference/migration.sql`
- `scripts/e2e-server.mts`
- `scripts/e2e-single-connection.cjs`
- `src/app/api/profile/motion/route.ts`
- `src/components/ActionMenu.tsx`
- `src/components/HashOpen.tsx`
- `src/components/RefreshButton.tsx`
- `src/components/TripSwitcher.tsx`
- `src/components/stage/MotionApply.tsx`
- `src/components/stage/motion-save.ts`
- `src/lib/matching/sectors.ts`
- `src/lib/notify-after.ts`
- `src/lib/profile/mode.ts`
- `src/lib/trips/places-cache.ts`
- `tests/helpers/scenario.ts`
- `tests/integration/audit-fixes.test.ts`
- `tests/integration/scenarios-matching.test.ts`
- `tests/integration/test-accounts.test.ts`
