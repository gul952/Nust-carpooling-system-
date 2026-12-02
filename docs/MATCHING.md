# Matching engine

Pure TypeScript in `src/lib/matching/`: no database, no network, no clock. It works on plain data (`types.ts`), so every rule is testable. `adapter.ts` turns database rows into this data and `service.ts` runs the engine over them (section 9). `pair.ts` (Part 8) combines days, directions and events on top of the single-leg scoring described here (section 7).

## 1. Hard filters (`eligibility.ts`)

A pair that fails any of these is never suggested, whatever else matches. Order matters only for the reported reason.

| Reason                     | Rule                                                            |
| -------------------------- | --------------------------------------------------------------- |
| `WRONG_ROLES`              | one side must be offering, the other finding                    |
| `SAME_STUDENT`             | never match a student with themselves                           |
| `ACCOUNT_INACTIVE`         | both accounts active                                            |
| `TRIP_INACTIVE`            | both trips ACTIVE (drafts and paused trips are never matched)   |
| `GENDER`                   | **same gender only. A prerequisite, never part of the score**   |
| `FULL`                     | provider has a seat available                                   |
| `FARE_NO_OVERLAP`          | the two private fare ranges overlap, or are at most Rs 50 apart |
| `TRIP_TYPE` / `EVENT_DATE` | regular with regular, one-time with one-time on the same date   |
| `NO_COMMON_DIRECTION`      | share going to NUST and/or leaving NUST ("Both" covers either)  |

Everything else (distance, time, destination, vehicle) is flexible and handled by scoring.

## 2. The central idea

A gap is acceptable when the **larger** of the two students' flexibility covers it, because either side can bridge the gap. Being covered by only one side costs a little more than being covered by both. This follows published carpool matching designs (a rider search radius plus a driver detour radius) and yields more matches than requiring both to agree.

"As flexible as possible" is scored as a very large finite window (30 km, 8 hours), so **becoming more flexible never lowers a score** (checked by property tests).

## 3. Factors (each 0 to 1) and weights

Weights live in `src/config/app.ts`; shaping numbers in `src/lib/matching/tuning.ts`.

| Factor                  | Weight | How it is scored                                                                                                                                                                                                                       |
| ----------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location (home side)    | 35     | Best pair of acceptable spots. Feasible if the gap is within the larger reach. 1 within 0.3 km, falling to 0.5 at the edge of the reach. A route factor (0.6 to 1) applies only when the provider has to detour to collect the seeker. |
| Time                    | 30     | Per leg: feasible if the difference is within the larger flexibility. 1 when exact; falls by 0.2 across the window; minus 0.1 when only one side's flexibility covers it. A feasible leg never scores below 0.7.                       |
| Destination (NUST side) | 20     | Provider goes anywhere: 1. Seeker accepts anywhere, provider named places: 0.9. Same named place: 1. Different places: falls with distance (floor 0.3).                                                                                |
| Vehicle                 | 10     | Seeker's preference is soft: matching or "either" = 1, otherwise 0.4. Never excludes.                                                                                                                                                  |
| Fare                    | 5      | Overlap as a share of the narrower range (1 when one range is inside the other). Ranges that miss each other by up to Rs 50 score a small fixed amount and read "Fare ranges are close but do not overlap".                            |

`weightedScore` = sum of factor x weight, rounded: a whole number from 0 to 100.

### Distances

- A sector's reach is at least 500 m when non-zero (sectors are about a kilometre wide and measured from the centre). "Only this sector" (0 m) only matches the same sector, unless the other student's reach covers the gap.
- Route: detour = provider spot to seeker spot to destination, minus provider spot to destination. It is zero when the seeker's own reach covers the gap (the seeker goes to the provider). Straight-line, not navigation.

## 4. Explanations (`score.ts`)

Short neutral lines such as "Same pickup area", "Morning times 15 minutes apart, within your flexibility", "Fare ranges overlap". They **never** contain fares or exact coordinates; gaps are rounded to 0.1 km. A failed leg is explained with `explainRejectedLeg` (for "Return: not compatible").

## 5. The plan's worked example

Provider: G-13/1 (2 km, plus G-13/2 and G-14), 8:00 ±20, car, Rs. 400 to 500, drops at SEECS. Seeker: G-13/2, 8:15 ±20, car, Rs. 350 to 450.
Result: **91%** (location 1.00, time 0.85, destination 0.90, vehicle 1.00, fare 0.50).
A motorbike preference gives 85%; 25 minutes later makes the leg infeasible; a male seeker, non-overlapping fares, or a full provider are refused.

## 6. Tests

`matching.test.ts` pins every rule and number above. `properties.test.ts` checks rules that must hold for any input over thousands of random pairs (seeded, reproducible): bounds, symmetry, "more flexibility never hurts", "closer never scores lower", "adding an acceptable place never lowers the best score", gender never affects any factor, fare symmetry, detour limits.

## 7. A whole pair: days, directions and events (`pair.ts`)

`matchTrips(provider, seeker)` returns either a refusal with a reason or a match with a percentage, the days that work, a result per direction, a plain-language summary and the explanation.

1. **Hard rules** (section 1), then the home areas must be able to meet (`LOCATION_TOO_FAR` otherwise).
2. **Slot by slot.** Every (day, direction) the seeker wants is compared with what the provider offers on that day, using each student's own times and flexibility. A pair works if at least one slot works, so it can be a **Monday and Wednesday** match or a **morning-only** match. No working slot gives `NO_COMPATIBLE_TIME`.
3. **Time factor** = the average time score over the slots that work.
4. **Coverage** = working slots divided by **all** the trips the seeker wants (including directions the provider does not offer). The whole score is multiplied by `0.6 + 0.4 x coverage` (floor in `tuning.ts`). A pair serving half of what you need ranks clearly below one serving all of it but still counts. **Partial matches:** when coverage is under half (`suggestedMinCoverage`), the card says "Only part of the trips you need" and is never put under "Suggested for you", however high its score, and a driver covering both directions outranks one covering a single direction.
5. **Events.** The date must be equal (hard rule). The same event (names equal after tidying, or all words of the shorter name inside the longer one, at least two words) adds **5 points**, capped at 100. A different name on the same date never rejects; it just earns no bonus.
6. **Per direction.** Each direction gets its own score and label (strong 85+, good 70+, fair 50+, weak below): "Going to NUST: Monday & Wednesday (strong match)", "Leaving NUST: not compatible". A direction's label is about that direction alone, so it can be strong while the whole pair is only good.
7. **Ranking** (`compareMatches`, `matchAgainst`, `findAllMatches`): score, then the number of working trips, then the smaller gap. Deterministic, and independent of the order days were saved in.

### Worked results (real engine output)

| Scenario                                                                                    | Result                                                                   |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Plan section 59: Monday to Friday, 8:00 / 4:00 PM against 8:15 / 4:10 PM, G-13/1 and G-13/2 | **92%**, all five days, both directions strong                           |
| Plan section 60: NUST Concert return, 8:00 PM against 8:15 PM, same event and date          | **98%**, same event                                                      |
| Plan section 32: morning 8:00 against 8:15, evening 4:00 PM against 5:30 PM                 | **79%**, morning strong, evening "not compatible" (a morning-only match) |
| Plan section 31: provider Monday to Thursday against seeker Monday, Wednesday, Friday       | **81%**, compatible days Monday and Wednesday, Friday not covered        |

### Explanation lines

Every line is one of a fixed set of sentence shapes (enforced by a test that checks thousands of random pairs), so fares, exact points and personal details can never appear.

## 8. Closeness blend (fix found while building Part 9)

Fitting inside the students' flexibility ("comfort") is not the same as being close. A faraway student with a very wide "go anywhere" setting used to score as well as a near one, because both were fully inside their windows. The location and time factors are therefore a 50/50 blend (`tuning.ts`):

`factor = 0.5 x closeness + 0.5 x comfort`

- **Location closeness** falls linearly with the real gap, from 1 at no gap to 0.2 at 10 km.
- **Time closeness** falls linearly with the real difference, from 1 at no difference to 0.3 at 90 minutes.
- Comfort is the factor described in section 3, so everything there still holds; infeasible gaps are still refused outright.

This is why the plan's Monday-and-Wednesday example now scores 81% rather than 79%.

## 9. From database to cards (Part 9)

- `adapter.ts` turns a trip row (with its student, schedule and places) into the engine's trip.
- `service.ts`, `findMatchFeed(db, studentId, tripId)`: the trip must belong to the student (otherwise 404). Candidates are narrowed **in SQL first** (active account and trip, the other side, the same gender, seats, overlapping fares, same trip type and event date), then scored by the engine and ranked. Relationships already `DECLINED` or `CANCELLED` are hidden; any other relationship status is passed through to the card.
- `cards.ts`, `buildCard`: an anonymous card is built **field by field from a whitelist** (`CARD_FIELDS`), never by copying a row: department, batch, degree level, trip type and direction, event, schedule summary, general areas (sector or place names, never a pin or a custom place name), vehicle, seats, score, strength, compatible days, summary and approved explanation lines.
- **Feeds:** "Suggested for you" is the best matches scoring 70 or more that are not partial (at most 5); "Other relevant students" are the remaining matches (at most 30).
- **API and pages:** `GET /api/matches?tripId=` (signed in, own trip only) and `/matches`. The request button is disabled until Part 10.
- **Privacy tests:** integration tests scan feeds for names, emails, coordinates, fares and custom place names, and a live HTTP scan of the API JSON and the rendered page was run.

## 10. Finished events stop matching

A one-time trip is live **all through its event day** and over from midnight after it, **Pakistan time** (UTC+5, no daylight saving). From then on: the trip matches nobody and nobody matches it (feeds, requests and the administrator's suggestions all go through `toMatchTrip`, which returns nothing for a finished event); its own feed reports the state `ENDED`; the dashboard tags it "Event passed". A carpool that was already confirmed stays visible. Regular commutes never end. Tests pass an explicit "now", so they never depend on the real date.

## 11. A closed side matches nobody

A student's Offer / Find / Either choice decides which of their trips take part. `toMatchTrip` (the one door every feed, request and administrator suggestion goes through) returns nothing for a trip on a side the choice closes, so that trip matches nobody and nobody matches it, exactly like a paused trip, and its own feed is empty (`NOT_ACTIVE`). The trip and its data are kept. The rule lives in `src/lib/profile/mode.ts` (`modeAllows`, `closedRoles`).

## 12. Speed without stale answers

Only reference data is cached; no match result and nothing about a student ever is.

- The sector list that names areas on cards (`sectors.ts`) is kept for 10 minutes per server instance. It changes only when the database is re-seeded, and it used to cost a query per trip on every page.
- The list of places the trip pickers offer (`src/lib/trips/places-cache.ts`) is kept for an hour with Next's `"use cache"` and the tag `places`.
- The reads of one feed (candidates, requests already made, sectors) and of one dashboard (trips, matches, feeds) run side by side. Reads inside a transaction stay one after the other, because a connection answers one query at a time.

## 13. Later improvements (owner-approved)

- **Lower coverage floor and a partial label** (section 7, step 4): a pair that serves only some of what you need is still shown, labelled, and kept out of "Suggested".
- **Fare near-miss:** ranges that miss by at most `fareToleranceRs` (Rs 50) are still eligible (the SQL narrowing is widened by the same amount) and say so. Overlapping or touching ranges are unchanged.
- **Typed places snap to the list** (`src/lib/place-match.ts`, `PlacePicker.tsx`): "Other sectors" and campus places are chosen from the known list. Typing shows the closest listed places (ignoring case, spaces and punctuation, so "G-13/1" finds G-13/1; a small typo is tolerated unless the text contains digits, so "g13" never offers G-10); Enter takes the first. The full list is shown only when the student asks to browse it. A custom place accepts a place name or "lat, lng" (either order); coordinates outside the service area are refused with a message.
- **Trip numbers:** trips are numbered oldest first ("Trip 2 · Regular commute · Mon, Wed to NUST 8:00 AM"), so two similar trips can be told apart on Matches and My trips.
- **Request expiry and a cap** (`expiry.ts`, see `REQUESTS.md`): unanswered requests expire after 7 days; at most 5 open requests per trip.
- **What matters most (weights from a ranking)** (`priorities.ts`): each student can rank the five factors. Rank 1 to 5 maps to 35 / 30 / 20 / 10 / 5, which are the default weights, so the default order (location, time, destination, vehicle, fare) reproduces the original scores exactly. A pair uses the **average of the two students' weights**, so both see the same percentage. This is rank-based weighting, a standard way of turning "most important first" into weights; with five factors the common rank-sum rule gives almost the same ladder (about 33 / 27 / 20 / 13 / 7). Students set it at first login (Dashboard, "What matters most to you?") and any time in the profile ("What matters most"), with Up and Down buttons; every move is saved at once, and "Back to the usual order" clears it. Code: `RankingForm.tsx`, `POST /api/profile/priorities`, `src/lib/profile/prefs-db.ts`.

- **New badge:** a card is **New** when the other trip appeared or changed after the student's last visit to Matches (`Student.matchesSeenAt`, set when they leave the page through `POST /api/matches/seen`). Nothing is new before the first visit, and a pair already in a request is never new.
- **Strong-match email** (opt-in, `Student.notifyNewMatches`, off by default): when a trip goes live or is changed, students it matches at **85 or more** (not partial, no request yet) get one email saying a strong match is waiting, at most **one a day** each (`Student.matchEmailAt`, claimed with one conditional update so two trips cannot both send). It never names the other student. Code: `src/lib/matching/alerts.ts`, sent after the response by `alertStrongMatchesAfter`.
- **Storage note:** these four columns are read and written with parameterised SQL in `prefs-db.ts` (times as explicit UTC), so they work with any generated client.
