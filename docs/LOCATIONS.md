# Locations

## Two sides

Every trip has a **home side** (where the student lives) and a **campus side** (NUST).

| Direction     | Home side stored as | Campus side stored as                   |
| ------------- | ------------------- | --------------------------------------- |
| Going to NUST | PICKUP              | DROPOFF                                 |
| Both ways     | PICKUP              | DROPOFF (the evening leg reverses them) |
| Leaving NUST  | DROPOFF             | PICKUP                                  |

Switching a trip between "leaving NUST" and the other directions swaps the saved roles in the same transaction.

## Home side

- **Anchor** (`isPrimary`): a sector (from the seeded places), a map pin, or a custom place (name plus pin). The radius is measured from it.
- **Radius**: 500 m, 1, 2, 3, 5, 10 km, or as far as needed (`NULL`). Stored on the anchor row only.
- **Extra sectors**: up to 8 more acceptable sectors, stored with radius 0 (exactly that sector). A trip may have no anchor and only extra sectors.

## Campus side

Anywhere at NUST (`NUST_GENERAL`), or up to 6 specific gates, schools/departments and landmarks.

## Privacy

- Pins are rounded to 5 decimals (about 1 m) and must be inside Islamabad/Rawalpindi.
- Sector and NUST rows hold only a reference to a seeded place. The database refuses coordinates on them.
- Public cards (Part 9) show only the sector-level area, derived from a pin with `nearestPlace` in `src/lib/geo.ts`. Exact points are never sent to other students.

## Code map

`src/lib/trips/locations.ts` (rules, rows, summaries) · `locations-form.ts` (form state) · `service.ts` (`setTripLocations`, `getTripLocations`, `listPlaces`) · `src/lib/geo.ts` · `src/components/LocationMap.tsx` · `src/app/(app)/trips/LocationsForm.tsx` · `src/app/api/trips/[id]/locations` · tests: `src/lib/trips/locations.test.ts`, `src/lib/geo.test.ts`, `tests/integration/locations.test.ts`, `tests/migrations.test.ts`.
