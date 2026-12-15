# Database

Postgres on Neon (free plan, Singapore). Schema: `prisma/schema.prisma`. Migrations: `prisma/migrations/`.

## Conventions

- Times are minutes since midnight (0-1439), Pakistan time. Money is whole PKR.
- Flexibility (`*FlexMinutes`) and radius (`radiusM`): `0` = none, `N` = that amount, `NULL` = as much as possible.
- Exact coordinates (`TripLocation.lat/lng`) are **private**. Public/card APIs must expose sector-level areas only.
- Emails are stored lowercase. `AccountStatus.REMOVED` is an admin soft-delete.

## Models

| Model                      | Purpose                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Department, Place          | Seeded reference data (departments; sectors, NUST gates, NUST departments with approximate coordinates)                                            |
| Student                    | Verified identity, gender, degree level, role, account status, Offer/Find/Either `mode`, saved map-animation choice `motionOn` (null until chosen) |
| EmailVerification, Session | Email verification codes and revocable sessions                                                                                                    |
| Trip                       | One side of a match (`role` OFFER or FIND), regular or one-time, direction, status, private fare range, vehicle/seats                              |
| ScheduleSlot               | Per-day going/leaving minutes and flexibility (one-time trips use one row with `day = NULL`)                                                       |
| TripLocation               | Pickup and drop-off areas: NUST general/gate/department, sector, map point, custom; optional radius                                                |
| Match                      | Provider/seeker pair with score, explanation, source, status and per-side acceptance timestamps                                                    |
| AdminAction                | Audit trail of admin actions                                                                                                                       |

## Enforced in the database (CHECK constraints)

- Fare: `fareMin >= 0` and `fareMax >= fareMin`.
- Seats: 1-8 total, `0 <= seatsAvailable <= totalSeats`, motorbike = 1 seat.
- **Trip status DRAFT** may be incomplete (no fare, vehicle or seats). ACTIVE and INACTIVE (matchable) trips must have a fare range and their role's vehicle fields (OFFER: vehicle and seats; FIND: vehicle preference). Fields of the other role must always be empty. Fare is both-or-neither.
- ONE_TIME trips need `eventDate`; REGULAR trips carry no event fields.
- Schedule minutes in range, at least one direction per slot, flexibility not negative.
- Location kinds carry the right fields (a place for gate, department, landmark and sector; coordinates for map points; a label for custom).
- Match score 0-100, different students and trips, **status MUTUALLY_ACCEPTED/CONFIRMED requires both sides accepted** (privacy gate).

## Working with the database

- Seed and migrate through the **DB · Deploy** workflow (Actions tab). Seeding is idempotent.
- After editing the schema use **DB · Generate migration**; see `PROGRESS.md` for the full steps.
- Read workflow output in the run's log on the Actions tab (a scrubbed copy is also saved as `deploy-N.log` on a `ci-logs` branch, created when needed).
