import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PLACES } from "../../prisma/seed-data";
import {
  locationsStateFromRows,
  stateToLocationsPayload,
  emptyLocationsState,
} from "@/lib/trips/locations-form";
import { locationsInputSchema } from "@/lib/trips/locations";
import { makeTripInputSchema } from "@/lib/trips/schedule";
import {
  createTrip,
  deleteTrip,
  getTripLocations,
  listPlaces,
  listTrips,
  setTripLocations,
  updateTrip,
} from "@/lib/trips/service";
import { createTestDb, type TestDb } from "../helpers/test-db";

const tripSchema = makeTripInputSchema(() => new Date("2026-10-10T08:00:00Z"));
let tdb: TestDb;
let alice: { id: string; mode: "EITHER" };
let bob: { id: string; mode: "EITHER" };

const week = (direction: "TO_NUST" | "FROM_NUST" | "BOTH" = "BOTH") =>
  tripSchema.parse({
    role: "OFFER",
    tripType: "REGULAR",
    direction,
    schedule: [
      {
        day: "MON",
        ...(direction !== "FROM_NUST" ? { going: "08:00" } : {}),
        ...(direction !== "TO_NUST" ? { leaving: "16:00" } : {}),
      },
    ],
  });

const provider = (over: Record<string, unknown> = {}) =>
  locationsInputSchema.parse({
    home: {
      anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
      radius: 2000,
      regions: ["SECTOR_G-13/2", "SECTOR_G-14"],
    },
    campus: { anywhere: false, places: ["DEPT_SEECS", "GATE_1"] },
    ...over,
  });

beforeAll(async () => {
  tdb = await createTestDb();
  await tdb.prisma.place.createMany({
    data: PLACES.map((p) => ({
      code: p.code,
      kind: p.kind,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      verified: p.verified,
    })),
  });
}, 60_000);
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
  const mk = (email: string) =>
    tdb.prisma.student.create({
      data: {
        email,
        name: "T S",
        departmentCode: "SEECS",
        batch: 2024,
        degreeLevel: "BACHELORS",
        gender: "FEMALE",
        emailVerifiedAt: new Date(),
        mode: "EITHER",
      },
    });
  alice = { id: (await mk("alice.bscs24seecs@seecs.edu.pk")).id, mode: "EITHER" };
  bob = { id: (await mk("bob.bscs24seecs@seecs.edu.pk")).id, mode: "EITHER" };
});

describe("setTripLocations", () => {
  it("stores the plan's provider example for a TO_NUST trip", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(tdb.prisma, alice.id, t.id, provider());
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    const pickups = rows.filter((r) => r.role === "PICKUP");
    expect(pickups.map((r) => [r.place?.code, r.radiusM, r.isPrimary])).toEqual([
      ["SECTOR_G-13/1", 2000, true],
      ["SECTOR_G-13/2", 0, false],
      ["SECTOR_G-14", 0, false],
    ]);
    expect(
      rows
        .filter((r) => r.role === "DROPOFF")
        .map((r) => r.place?.code)
        .sort(),
    ).toEqual(["DEPT_SEECS", "GATE_1"]);
  });

  it("uses opposite roles for a trip that leaves NUST", async () => {
    const t = await createTrip(tdb.prisma, alice, week("FROM_NUST"));
    await setTripLocations(tdb.prisma, alice.id, t.id, provider());
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows.find((r) => r.isPrimary)?.role).toBe("DROPOFF");
    expect(rows.find((r) => r.place?.code === "DEPT_SEECS")?.role).toBe("PICKUP");
  });

  it("stores exact coordinates only for map pins", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(
      tdb.prisma,
      alice.id,
      t.id,
      provider({
        home: {
          anchor: {
            kind: "CUSTOM",
            lat: 33.652347,
            lng: 72.957123,
            label: "Near Sitara Market",
          },
          radius: 1000,
        },
      }),
    );
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    const anchor = rows.find((r) => r.isPrimary)!;
    expect(anchor).toMatchObject({
      kind: "CUSTOM",
      lat: 33.65235,
      lng: 72.95712,
      label: "Near Sitara Market",
      radiusM: 1000,
    });
    expect(
      rows.filter((r) => !r.isPrimary).every((r) => r.lat === null && r.lng === null),
    ).toBe(true);
  });

  it("replaces previous locations instead of adding to them", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(tdb.prisma, alice.id, t.id, provider());
    await setTripLocations(
      tdb.prisma,
      alice.id,
      t.id,
      provider({
        home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_H-13" }, radius: "ANY" },
        campus: { anywhere: true },
      }),
    );
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.isPrimary)).toMatchObject({ radiusM: null });
    expect(rows.find((r) => r.kind === "NUST_GENERAL")).toBeTruthy();
  });

  it("supports a sectors-only trip (no anchor, so no radius)", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(
      tdb.prisma,
      alice.id,
      t.id,
      locationsInputSchema.parse({
        home: { regions: ["SECTOR_G-13/1", "SECTOR_G-14"] },
        campus: { anywhere: true },
      }),
    );
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows.some((r) => r.isPrimary)).toBe(false);
    expect(rows.filter((r) => r.role === "PICKUP").every((r) => r.radiusM === 0)).toBe(
      true,
    );
  });

  it("rejects unknown places with a clear error and changes nothing", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(tdb.prisma, alice.id, t.id, provider());
    await expect(
      setTripLocations(
        tdb.prisma,
        alice.id,
        t.id,
        provider({ home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_NOPE" } } }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_LOCATION", status: 422 });
    expect(await tdb.prisma.tripLocation.count({ where: { tripId: t.id } })).toBe(5); // untouched
  });

  it("hides other students' trips (404)", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await expect(
      setTripLocations(tdb.prisma, bob.id, t.id, provider()),
    ).rejects.toMatchObject({ code: "TRIP_NOT_FOUND" });
    await expect(getTripLocations(tdb.prisma, bob.id, t.id)).rejects.toMatchObject({
      code: "TRIP_NOT_FOUND",
    });
  });

  it("is removed together with the trip", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(tdb.prisma, alice.id, t.id, provider());
    await deleteTrip(tdb.prisma, alice.id, t.id);
    expect(await tdb.prisma.tripLocation.count()).toBe(0);
  });
});

describe("distance options", () => {
  it("stores a typed distance (150 m) on the anchor", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(
      tdb.prisma,
      alice.id,
      t.id,
      provider({
        home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 150 },
      }),
    );
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows.find((r) => r.isPrimary)?.radiusM).toBe(150);
    expect(locationsStateFromRows("TO_NUST", rows)).toMatchObject({
      radius: 150,
      customText: "150 m",
    });
  });

  it("applies the distance around every chosen sector in RADIUS mode and restores the toggle", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(
      tdb.prisma,
      alice.id,
      t.id,
      provider({
        home: {
          anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
          radius: 1500,
          regions: ["SECTOR_G-13/2", "SECTOR_G-14"],
          regionMode: "RADIUS",
        },
      }),
    );
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows.filter((r) => r.role === "PICKUP").map((r) => r.radiusM)).toEqual([
      1500, 1500, 1500,
    ]);
    const state = locationsStateFromRows("TO_NUST", rows);
    expect(state).toMatchObject({
      regionMode: "RADIUS",
      radius: 1500,
      customText: "1.5 km",
    });
    expect(locationsInputSchema.parse(stateToLocationsPayload(state))).toEqual(
      provider({
        home: {
          anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
          radius: 1500,
          regions: ["SECTOR_G-13/2", "SECTOR_G-14"],
          regionMode: "RADIUS",
        },
      }),
    );
  });

  it("supports sectors only with a distance around each", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(
      tdb.prisma,
      alice.id,
      t.id,
      locationsInputSchema.parse({
        home: {
          regions: ["SECTOR_G-13/1", "SECTOR_G-14"],
          radius: 800,
          regionMode: "RADIUS",
        },
        campus: { anywhere: true },
      }),
    );
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows.some((r) => r.isPrimary)).toBe(false);
    expect(rows.filter((r) => r.role === "PICKUP").map((r) => r.radiusM)).toEqual([
      800, 800,
    ]);
    expect(locationsStateFromRows("TO_NUST", rows)).toMatchObject({
      regionMode: "RADIUS",
      radius: 800,
      customText: "800 m",
    });
  });

  it("keeps 'only these sectors' as exact (0) and still supports as far as needed", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(
      tdb.prisma,
      alice.id,
      t.id,
      provider({
        home: {
          anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
          radius: "ANY",
          regions: ["SECTOR_G-14"],
        },
      }),
    );
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows.find((r) => r.isPrimary)?.radiusM).toBeNull();
    expect(rows.find((r) => !r.isPrimary && r.role === "PICKUP")?.radiusM).toBe(0);
  });
});

describe("changing a trip's direction keeps locations meaningful", () => {
  it("swaps roles when switching between leaving NUST and going to NUST, and back", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(tdb.prisma, alice.id, t.id, provider());
    await updateTrip(tdb.prisma, alice, t.id, week("FROM_NUST"));
    let rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows.find((r) => r.isPrimary)?.role).toBe("DROPOFF");
    expect(rows.find((r) => r.place?.code === "GATE_1")?.role).toBe("PICKUP");
    await updateTrip(tdb.prisma, alice, t.id, week("BOTH"));
    rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    expect(rows.find((r) => r.isPrimary)?.role).toBe("PICKUP");
    expect(rows).toHaveLength(5);
  });

  it("leaves roles alone between TO_NUST and BOTH", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(tdb.prisma, alice.id, t.id, provider());
    await updateTrip(tdb.prisma, alice, t.id, week("BOTH"));
    expect(
      (await getTripLocations(tdb.prisma, alice.id, t.id)).find((r) => r.isPrimary)?.role,
    ).toBe("PICKUP");
  });
});

describe("listing", () => {
  it("lists seeded places for the pickers, including G-13 sub-sectors and NUST places", async () => {
    const places = await listPlaces(tdb.prisma);
    const codes = places.map((p) => p.code);
    for (const c of ["SECTOR_G-13/1", "SECTOR_H-12", "GATE_1", "DEPT_SEECS", "LM_METRO"])
      expect(codes).toContain(c);
  });
  it("includes locations when listing trips", async () => {
    const t = await createTrip(tdb.prisma, alice, week("TO_NUST"));
    await setTripLocations(tdb.prisma, alice.id, t.id, provider());
    const [listed] = await listTrips(tdb.prisma, alice.id);
    expect(listed.locations).toHaveLength(5);
  });
});

describe("form state round trip", () => {
  const roundTrip = async (
    direction: "TO_NUST" | "FROM_NUST",
    input: ReturnType<typeof provider>,
  ) => {
    const t = await createTrip(tdb.prisma, alice, week(direction));
    await setTripLocations(tdb.prisma, alice.id, t.id, input);
    const rows = await getTripLocations(tdb.prisma, alice.id, t.id);
    return locationsStateFromRows(direction, rows);
  };

  it("restores a sector anchor, radius, extra sectors and NUST places", async () => {
    const state = await roundTrip("TO_NUST", provider());
    expect(state).toMatchObject({
      anchorKind: "SECTOR",
      sectorCode: "SECTOR_G-13/1",
      radius: 2000,
      anywhere: false,
    });
    expect(state.regions.sort()).toEqual(["SECTOR_G-13/2", "SECTOR_G-14"]);
    expect(state.campusPlaces.sort()).toEqual(["DEPT_SEECS", "GATE_1"]);
    expect(locationsInputSchema.parse(stateToLocationsPayload(state))).toEqual(
      provider(),
    );
  });

  it("restores a pinned location for a trip leaving NUST", async () => {
    const input = provider({
      home: {
        anchor: { kind: "MAP_POINT", lat: 33.65234, lng: 72.95712 },
        radius: "ANY",
      },
      campus: { anywhere: true },
    });
    const state = await roundTrip("FROM_NUST", input);
    expect(state).toMatchObject({
      anchorKind: "MAP_POINT",
      pin: { lat: 33.65234, lng: 72.95712 },
      radius: "ANY",
      anywhere: true,
    });
    expect(locationsInputSchema.parse(stateToLocationsPayload(state))).toEqual(input);
  });

  it("starts from sensible defaults when nothing is saved", () => {
    const s = emptyLocationsState();
    expect(s).toMatchObject({
      anchorKind: "SECTOR",
      radius: 2000,
      anywhere: true,
      regions: [],
    });
    expect(locationsStateFromRows("TO_NUST", [])).toEqual(s);
  });
});
