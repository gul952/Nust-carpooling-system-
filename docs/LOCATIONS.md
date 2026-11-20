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

## Finding a place on the map (search and pin)

The map is **OpenStreetMap through Leaflet**, not Google Maps. Google Maps needs a billing account with a card even for its free allowance, and the project must stay free with no card, so it was not used. What the owner asked for is all there:

1. **Search for a place** (above the map, whenever the home spot is a map point or custom place): our own list (Islamabad sectors and every NUST place) answers instantly as you type; pressing **Search** also asks OpenStreetMap's public search (Nominatim), which knows streets, markets and neighbourhoods across Islamabad and Rawalpindi, so a student coming from Pindi can find their area by name.
2. Choosing a result drops the pin there and moves the map. The student can then **drag the pin to the exact spot**, or simply **tap the map** anywhere, or use "my location".
3. Nothing else changed: the pin is still rounded to about 1 m, must be inside Islamabad/Rawalpindi, is never shown to other students (cards show only the nearest sector), and a custom place still needs a name (it is filled in from the search result).

Rules for the online search (`src/lib/place-search.ts`): one search per press of the button (never as you type) with a 1.2 s pause, at least 3 letters, at most 8 results, only results inside the service area, bad or hostile text kept as plain text, and a clear message if the service is busy or unreachable (the student can always tap the map instead). The search words go from the student's own browser to OpenStreetMap; we store nothing. Tiles and search results are (c) OpenStreetMap contributors, ODbL.

## NUST places (104 on the campus list)

The campus drop-off list is longer and searchable ("Find a place at NUST"; chosen places stay on top; long lists show the first 24 with "Show all"). The 31 original places (gates 1, 2, 4, 10, the sixteen departments and landmarks) now have **73 more from OpenStreetMap**: Gates 15 and 16; the Attar, Ghazali, Razi, Rumi, Fatima, Khadija, Ayesha, Zainab, Zakariya, Hajveri, Amna, Liaquat and Rehmat hostels; messes and cafes; sports grounds, courts, gym, pool and rink; the institutes IAEC, RIMMS and USPCAS-E; the CIE building; the SEECS UG, PG and faculty blocks; the exam centre and admin office; Masjid-e-Rehmat; the metro stops.

How it was made, so it can be redone: `scripts/osm-nust-export.py` (run by the GitHub Action **Data · OSM NUST export**, because the sandbox cannot reach OpenStreetMap) exports every named feature in the campus box to `scripts/data/nust-osm-features.jsonl`; `scripts/curate-nust-places.py` keeps hostels, food, sport, institutes, mosques, gates, and admin/academic buildings, and drops roads, paths, car parks, lawns, utilities, private apartments, anything off campus and anything already seeded; it writes `prisma/seed-nust-places.ts` (do not edit by hand). Run `python3 scripts/curate-nust-places.py --review` to see what was kept and dropped and why. Only places that are **named and mapped in OpenStreetMap** are included; nothing was added from memory. Anything missing can be added by mapping it in OpenStreetMap and re-running the two steps, or a student can search or tap the map.
