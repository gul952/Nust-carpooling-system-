# Trips

A **trip** is one side of a potential match: either offering a ride (`OFFER`) or looking for one (`FIND`). A student with "Either" owns trips of both kinds. Up to 10 trips per student.

## Lifecycle

`DRAFT` (wizard in progress, never matched) → `ACTIVE` (matchable) ⇄ `INACTIVE` (paused). The database refuses ACTIVE/INACTIVE unless the trip is complete. Part 4 creates drafts; activation arrives once locations and vehicle/fare exist (Parts 5 and 6).

## Fields collected in Part 4

- **Role**: only students who chose Either pick; "Offer a ride" students create OFFER trips, "Find a ride" students create FIND trips. A live trip cannot switch role.
- **Type**: regular commute (weekly) or one-time / event.
- **Direction**: going to NUST, leaving NUST, or both.
- **Regular schedule**: tick the days; each day has its own going time, leaving time, and flexibility. Days left unticked are simply not travelled.
- **Event**: name (2-80 characters), date (Pakistan time, today up to one year ahead), going/leaving time and flexibility.

## Rules

| Direction     | Going time                               | Leaving time |
| ------------- | ---------------------------------------- | ------------ |
| Going to NUST | required                                 | not allowed  |
| Leaving NUST  | not allowed                              | required     |
| Both ways     | at least one of the two on each day used |              |

- Flexibility options: exact time, ±10, ±20, ±30, ±40, ±60 minutes, or as flexible as possible (stored as NULL). Default ±20.
- Times are stored as minutes since midnight. One-time trips use a single schedule row with no day.
- Switching the direction in the form drops times that no longer apply, so there is no confusing error.

## Code map

`src/lib/trips/schedule.ts` (rules) · `form.ts` (form state) · `service.ts` (database) · `src/app/api/trips` · `src/app/(app)/trips` · tests: `src/lib/trips/schedule.test.ts`, `tests/integration/trips.test.ts`.
