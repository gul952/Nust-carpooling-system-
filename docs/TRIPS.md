# Trips

A **trip** is one side of a potential match: either offering a ride (`OFFER`) or looking for one (`FIND`). A student with "Either" owns trips of both kinds. Up to 10 trips per student.

## Lifecycle

`DRAFT` (wizard in progress, never matched) → `ACTIVE` (matchable) ⇄ `INACTIVE` (paused). The database refuses ACTIVE/INACTIVE unless the trip is complete. A draft becomes ACTIVE only when every step is complete (see Activation below).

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

## Step 3: vehicle, seats and fare

- **Provider (OFFER)**: vehicle (car or motorbike) and passenger seats (car 1 to 6, motorbike exactly 1). Seats are tracked: `seatsAvailable = totalSeats - confirmed passengers`.
- **Seeker (FIND)**: vehicle preference (car, motorbike or either). It is a soft preference that lowers a score; it never excludes a match.
- **Fare (both)**: a private range of whole rupees: what the student will pay (seeker) or is willing to receive (provider). The student enters a lowest and a highest; there is **no business cap**, only a technical ceiling of 2,000,000,000 so the number fits the database. The highest cannot be below the lowest. Only the owner ever sees it (and administrators reviewing a profile). Matching only checks that two ranges overlap.
- Switching a draft between offering and finding clears vehicle, seats and fare.

## Activation

A trip can be activated when it has a schedule, locations on both the home and campus side, and its vehicle and fare. Otherwise activation is refused and names the missing steps. Active trips can be paused and resumed. A draft cannot be paused. The database independently refuses any ACTIVE or INACTIVE trip without a fare range and its role's vehicle fields.
Editing the schedule or locations of a live trip keeps it live.

## Code map (Part 6)

`src/lib/trips/vehicle-fare.ts` (rules and wording) · `completeness.ts` (what is missing) · `service.ts` (`setTripVehicleAndFare`, `setTripStatus`) · `src/app/api/trips/[id]/vehicle` and `/status` · `src/app/(app)/trips/VehicleFareForm.tsx` and `[id]/vehicle` · tests: `vehicle-fare.test.ts`, `tests/integration/vehicle.test.ts`.
