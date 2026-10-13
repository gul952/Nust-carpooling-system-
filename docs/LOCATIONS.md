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

- **Main spot** (`isPrimary`): a sector, a map pin, or a custom place (name plus pin). The distance is measured from it.
- **Distance**: quick picks 200 m, 500 m, 1, 2, 3, 5, 10 km or "as far as needed" (`NULL`), or **type any distance** from **100 m to 30 km** ("150 m", "1.5 km", "2km"). With no unit, a number under 100 is read as km and anything else as metres. There is never a smaller value than 100 m (always some flexibility, enforced in the database; map pins are only accurate to about 10-30 m). A rough walking time (seekers, short distances) or driving time (providers) is shown next to it.
- **Other sectors** (up to 8), with a choice that appears once any are added:
  - **Only these sectors**: stored with distance 0 (exactly that sector).
  - **Within the distance of each**: the same distance is applied automatically around every chosen sector (rows carry that distance, and the map draws a circle around each).
  - A trip can have only sectors and no main spot.
- **Wording** is personalised by `src/lib/trips/location-copy.ts`: a provider reads "Where can you pick students up?", a seeker reads "Where do you want to be picked up?", and both switch to dropping off when the trip leaves NUST. Covered by tests so the old generic phrasing cannot return.

## Campus side

Anywhere at NUST (`NUST_GENERAL`), or up to 6 specific gates, schools/departments and landmarks.

## Privacy

- Pins are rounded to 5 decimals (about 1 m) and must be inside Islamabad/Rawalpindi.
- Sector and NUST rows hold only a reference to a seeded place. The database refuses coordinates on them.
- Public cards (Part 9) show only the sector-level area, derived from a pin with `nearestPlace` in `src/lib/geo.ts`. Exact points are never sent to other students.

## Code map

`src/lib/trips/locations.ts` (rules, rows, summaries) · `locations-form.ts` (form state) · `service.ts` (`setTripLocations`, `getTripLocations`, `listPlaces`) · `src/lib/geo.ts` · `src/components/LocationMap.tsx` · `src/app/(app)/trips/LocationsForm.tsx` · `src/app/api/trips/[id]/locations` · tests: `src/lib/trips/locations.test.ts`, `src/lib/geo.test.ts`, `tests/integration/locations.test.ts`, `tests/migrations.test.ts`.

## How the distances will be used in matching (Part 7)

Each home-side row is a place plus a distance. Two trips are compatible on the home side when the distance between their spots is within **the larger of the two students' distances**: either side's flexibility can bridge the gap. If the seeker's distance covers it, the seeker goes to the provider's spot. Otherwise, if the provider's covers it, the provider detours to the seeker. This follows published carpool matching designs (separate rider walking radius and driver detour radius) and gives more matches than requiring both to agree. A sector spot is about a kilometre wide and is measured from its centre, so the engine treats a sector's effective distance as at least that sector's own extent.
