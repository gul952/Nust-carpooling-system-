# Matching engine

Pure TypeScript in `src/lib/matching/`: no database, no network, no clock. It works on plain data (`types.ts`), so every rule is testable. An adapter that turns database rows into this data comes with the match feeds (Part 9). Part 8 combines days, mornings and evenings and events on top of the single-leg scoring described here.

## 1. Hard filters (`eligibility.ts`)

A pair that fails any of these is never suggested, whatever else matches. Order matters only for the reported reason.

| Reason                     | Rule                                                           |
| -------------------------- | -------------------------------------------------------------- |
| `WRONG_ROLES`              | one side must be offering, the other finding                   |
| `SAME_STUDENT`             | never match a student with themselves                          |
| `ACCOUNT_INACTIVE`         | both accounts active                                           |
| `TRIP_INACTIVE`            | both trips ACTIVE (drafts and paused trips are never matched)  |
| `GENDER`                   | **same gender only. A prerequisite, never part of the score**  |
| `FULL`                     | provider has a seat available                                  |
| `FARE_NO_OVERLAP`          | the two private fare ranges overlap (touching counts)          |
| `TRIP_TYPE` / `EVENT_DATE` | regular with regular, one-time with one-time on the same date  |
| `NO_COMMON_DIRECTION`      | share going to NUST and/or leaving NUST ("Both" covers either) |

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
| Fare                    | 5      | Overlap as a share of the narrower range (1 when one range is inside the other).                                                                                                                                                       |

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
