# Browser tests

These open the real site in a real browser (Chromium) and click through it the way a student would:
log in, find matches, send a request, accept it, switch from "Either" to "Offer a ride", turn the
animation off, check the phone layout. They complement `npm test`, which checks the matching logic
and the API directly without a browser.

## Run them

On GitHub (nothing to install): **Actions → "E2E · Browser tests" → Run workflow**, then pick the
branch. The report and any failure screenshots are attached to the run for a week.

On your computer:

```bash
npm install
npm run e2e:install   # once: downloads Chromium
npm run e2e           # builds the site, starts it on port 3210 and runs every test
```

The first run takes a couple of minutes because it builds the site. Useful options:

| Setting                    | What it does                                                      |
| -------------------------- | ----------------------------------------------------------------- |
| `E2E_SKIP_BUILD=1`         | Reuse the last `next build` (quicker when only the tests changed) |
| `npx playwright test -g X` | Run only tests whose name contains X                              |
| `npx playwright test --ui` | Watch and replay tests in Playwright's own window                 |
| `E2E_PORT`, `E2E_DB_PORT`  | Change the ports (3210 and 55434) if something else is using them |
| `PW_CHROME_PATH`           | Use a Chrome you already have instead of the downloaded Chromium  |
| `PW_NO_SANDBOX=1`          | Needed only when running as root inside a container               |

## What they run against

`scripts/e2e-server.mts` starts everything and stops it again afterwards:

1. an in-memory Postgres (PGlite) with every migration applied,
2. the real departments and places from `prisma/seed.ts`,
3. the 15 test students from `docs/test-accounts/seed.sql` (see `docs/TESTING.md` for who is who),
4. the production build of the site (`next build`, then `next start`).

Nothing here touches your Neon database, and no email can be sent (SMTP is left blank, so the
site only logs that it would have sent one). Every test starts by putting the test students back
exactly as `seed.sql` creates them, so tests do not affect each other.

`scripts/e2e-single-connection.cjs` gives the site a single database connection while testing,
because the in-memory database is one session shared by every connection and can mix up two
queries that arrive at the same moment. Neon (real Postgres) does not have that limit.

## What is covered

| File                | Checks                                                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout.spec.ts`    | Log in shows only the form; no footer bar; animation on = blurred map behind a large window and the car drives between stops; animation off = a plain site that never downloads the map; phone                                              |
| `profile.spec.ts`   | First-time setup saves the animation choice on the account; switching Either to Offer hides the rider side everywhere, after a warning that names what gets withdrawn                                                                       |
| `matching.spec.ts`  | What each test account sees on Matches (and why the others see nothing); request, accept, cancel; Withdraw on both sides and Decline on one; a full ride; Refresh                                                                           |
| `declutter.spec.ts` | "Why this match" is closed until opened; Edit menu; a trip with a confirmed carpool cannot be deleted and says why; one tab per side with a count of what needs an answer                                                                   |
| `journey.spec.ts`   | Step sidebar on the left with the current step highlighted, locked steps for a new student, tab bar on phones; first-visit tour appears once, can be skipped, walks through every step, replays from Profile, and waits until setup is done |
| `health.spec.ts`    | Every public and signed-in page, with animation on and off, loads without a console error or warning and without a failed or error response                                                                                                 |

## Writing more

- Sign in as a test account with `signedIn(browser, baseURL, "driver1")` from `helpers.ts`. It logs in
  through the same API the form uses and turns animation off, so pages open at once.
- Look only at what is on screen. After you move between pages the earlier ones stay in the document,
  hidden, so use `content(page)` (the visible `<main>`) and `article:visible` rather than a bare
  `article`.
- Prefer roles and visible text (`getByRole("button", { name: "Accept" })`) over class names.

## The how-it-works pictures

`public/guide/*.png` are screenshots of the real site with numbered markers, made by `e2e/capture-guide.spec.ts`. It is skipped in normal runs. To refresh them after a screen changes:

```bash
GUIDE=1 npx playwright test e2e/capture-guide.spec.ts
```

It logs in as the test accounts, adds the markers, crops each picture and also rewrites `src/app/how-it-works/images.json` (the sizes). Update the notes in `src/app/how-it-works/guide-content.ts` if a marker moves.
