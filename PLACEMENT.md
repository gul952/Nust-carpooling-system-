# Update 4: placement guide (branch `redesign`)

Adds the three things update 3 left out: **What matters most** (ranking), the **New** badge, and the optional **strong-match email**. Only files that changed since update 3: 25 to replace, 10 new. **Apply update 3 first** (or both together, 3 then 4). No `package.json` changes.

## 0. Database

**Nothing new to run.** The four columns come from update 3's migration `20261122120000_match_priorities_and_alerts`. If you have not run it yet, run it first (Neon SQL Editor, paste, run). This update reads and writes those columns with plain SQL, so it did not need the Prisma client regenerated.

## 1. Putting the files on GitHub

On the `redesign` branch use **Add file → Upload files** per folder (`src`, `docs`, `tests`, `e2e`, `public`) and the two root files. Folders keep their paths; existing files are replaced. The 4 pictures in `public/guide/` are binary and upload the same way.

## 2. What you get

- **What matters most to you?** In first-time setup (Dashboard) and in Profile → _What matters most_. Five things (pickup area, timing, place at NUST, vehicle, fare) with Up and Down buttons. Every move is saved at once; _Back to the usual order_ resets it. Rank 1 to 5 counts 35 / 30 / 20 / 10 / 5, and a pair uses the average of both students, so both see the same percentage.
- **New badge** on a match that appeared or changed since you last looked at Matches. Nothing is new before your first visit. It clears when you leave the page.
- **Email alerts** (Profile → _Email alerts_, **off by default**): one email when a match of 85% or more appears for you, at most one a day, never naming the other student. Sent after a trip is activated or edited. Needs your SMTP settings, same as the other emails; without them it is only logged.
- The how-it-works guide has an updated first-setup picture and two new FAQ answers.

## 3. Files to REPLACE

| File                                        | What changed                             |
| ------------------------------------------- | ---------------------------------------- |
| `DECISIONS.md`                              | decisions 150, 151                       |
| `PROGRESS.md`                               | status                                   |
| `docs/MATCHING.md`                          | ranking, New badge, email                |
| `e2e/capture-guide.spec.ts`                 | ranking picture                          |
| `public/guide/confirmed.png`                | picture (binary)                         |
| `public/guide/matches.png`                  | picture (binary)                         |
| `public/guide/requests.png`                 | picture (binary)                         |
| `public/guide/setup.png`                    | picture (binary)                         |
| `src/app/(app)/dashboard/page.tsx`          | ranking at first setup                   |
| `src/app/(app)/matches/page.tsx`            | marks matches as seen                    |
| `src/app/(app)/profile/page.tsx`            | What matters most + Email alerts         |
| `src/app/api/trips/[id]/locations/route.ts` | trip route: sends the alert after saving |
| `src/app/api/trips/[id]/route.ts`           | trip route: sends the alert after saving |
| `src/app/api/trips/[id]/status/route.ts`    | trip route: sends the alert after saving |
| `src/app/api/trips/[id]/vehicle/route.ts`   | trip route: sends the alert after saving |
| `src/app/how-it-works/guide-content.ts`     | setup notes and 2 FAQ answers            |
| `src/app/how-it-works/images.json`          | picture sizes                            |
| `src/components/MatchCard.tsx`              | New badge                                |
| `src/lib/matching/cards.ts`                 | isNew field                              |
| `src/lib/matching/requests.ts`              | rankings on request and accept           |
| `src/lib/matching/reveal.ts`                | rankings                                 |
| `src/lib/matching/service.ts`               | rankings and New                         |
| `src/lib/notify-after.ts`                   | sends the alert after the response       |
| `src/lib/notify.ts`                         | STRONG_MATCH email                       |
| `src/lib/profile/validation.ts`             | two new schemas                          |

## 4. NEW files

| File                                         | What it is                                       |
| -------------------------------------------- | ------------------------------------------------ |
| `e2e/priorities.spec.ts`                     | tests                                            |
| `src/app/api/matches/seen/route.ts`          | API route                                        |
| `src/app/api/profile/notifications/route.ts` | API route                                        |
| `src/app/api/profile/priorities/route.ts`    | API route                                        |
| `src/components/MarkMatchesSeen.tsx`         | marks matches seen when you leave                |
| `src/components/NotifyToggle.tsx`            | alert switch                                     |
| `src/components/RankingForm.tsx`             | ranking screen                                   |
| `src/lib/matching/alerts.ts`                 | strong-match email logic                         |
| `src/lib/profile/prefs-db.ts`                | database access for the four columns (plain SQL) |
| `tests/integration/prefs.test.ts`            | tests                                            |

## 5. Check it (5 minutes)

1. Make a new test account (or `new@carpool-test.seecs.edu.pk` from `docs/TESTING.md`): the welcome page asks **What matters most to you?** Move Fare to the top; it says Saved.
2. Profile → _What matters most_ shows your order; _Email alerts_ is unticked. Tick it.
3. Two accounts that match strongly (for example `driver1` and `rider1`): turn alerts on for one, activate or edit a trip on the other. With SMTP set, one email arrives; run it again the same day and none does. (Test accounts use a fake domain, so no real mailbox is ever emailed.)
4. Matches: after you add a new matching trip from another account, it shows **New** until you leave and come back.

## 6. What was verified

735 unit and integration tests (8 new, for the saved choices, the ranking changing the percentage on both sides, New, the email rules and times stored in UTC in two time zones), 37 browser tests (3 new), typecheck, lint, formatting, a production build, and an axe accessibility scan of the setup page, profile, matches and the guide at phone and desktop width, all clean.

## 7. Honest notes

- Updating a trip's pictures: the guide's setup picture was re-taken to show the new ranking section; the others were re-taken and are visually the same.
- **Not exercised with a real mail server.** The email logic is tested with a stand-in sender; actual sending uses the same code as your other emails.
- A trip's "New" is based on its last change, so editing a trip's fare can make it show as New again to others.
- The same `next build` advisory as before: it stops once; run the same command again. I did not run the upgrade it suggests.
- Admin suggestions still score with the default weights (they do not use students' rankings).
