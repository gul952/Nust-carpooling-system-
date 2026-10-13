import { describe, expect, it } from "vitest";
import {
  MIN_RADIUS_M,
  MAX_RADIUS_M,
  parseDistance,
  travelHint,
  buildLocationRows,
  describeLocations,
  locationRoles,
  locationsInputSchema,
  radiusLabel,
  type PlaceInfo,
} from "./locations";

const places = new Map<string, PlaceInfo>(
  [
    { id: "p1", code: "SECTOR_G-13/1", kind: "SECTOR", name: "G-13/1" },
    { id: "p2", code: "SECTOR_G-13/2", kind: "SECTOR", name: "G-13/2" },
    { id: "p3", code: "SECTOR_G-14", kind: "SECTOR", name: "G-14" },
    { id: "p4", code: "DEPT_SEECS", kind: "NUST_DEPARTMENT", name: "SEECS" },
    { id: "p5", code: "GATE_1", kind: "NUST_GATE", name: "Gate 1" },
    { id: "p6", code: "LM_METRO", kind: "NUST_LANDMARK", name: "NUST Metro Station" },
  ].map((p) => [p.code, p as PlaceInfo]),
);

const valid = (over: Record<string, unknown> = {}) => ({
  home: {
    anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
    radius: 2000,
    regions: ["SECTOR_G-13/2", "SECTOR_G-14"],
  },
  campus: { anywhere: false, places: ["DEPT_SEECS"] },
  ...over,
});
const messages = (input: unknown) => {
  const r = locationsInputSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("radius helpers", () => {
  it("labels distances", () => {
    expect(radiusLabel(150)).toBe("150 m");
    expect(radiusLabel(500)).toBe("500 m");
    expect(radiusLabel(2500)).toBe("2.5 km");
    expect(radiusLabel(2000)).toBe("2 km");
    expect(radiusLabel("ANY")).toMatch(/needed/);
  });
});

describe("locationRoles", () => {
  it("home is the pickup side except when leaving NUST", () => {
    expect(locationRoles("TO_NUST")).toEqual({ home: "PICKUP", campus: "DROPOFF" });
    expect(locationRoles("BOTH")).toEqual({ home: "PICKUP", campus: "DROPOFF" });
    expect(locationRoles("FROM_NUST")).toEqual({ home: "DROPOFF", campus: "PICKUP" });
  });
});

describe("locationsInputSchema", () => {
  it("accepts the plan's provider example (G-13/1 + 2 km + G-13/2 + G-14, drop at SEECS)", () => {
    const r = locationsInputSchema.parse(valid());
    expect(r.home.radiusM).toBe(2000);
    expect(r.home.regionCodes).toEqual(["SECTOR_G-13/2", "SECTOR_G-14"]);
    expect(r.campus).toEqual({ anywhere: false, placeCodes: ["DEPT_SEECS"] });
  });
  it("accepts a map pin, with or without a label", () => {
    expect(
      locationsInputSchema.safeParse(
        valid({ home: { anchor: { kind: "MAP_POINT", lat: 33.652, lng: 72.957 } } }),
      ).success,
    ).toBe(true);
    expect(
      locationsInputSchema.safeParse(
        valid({
          home: {
            anchor: {
              kind: "MAP_POINT",
              lat: 33.652,
              lng: 72.957,
              label: "Near the market",
            },
          },
        }),
      ).success,
    ).toBe(true);
  });
  it("requires a name for a custom place", () => {
    expect(
      messages(
        valid({
          home: { anchor: { kind: "CUSTOM", lat: 33.65, lng: 72.96, label: "" } },
        }),
      ).join(),
    ).toMatch(/Name your custom place/);
    expect(
      locationsInputSchema.safeParse(
        valid({
          home: {
            anchor: { kind: "CUSTOM", lat: 33.65, lng: 72.96, label: "Sitara Market" },
          },
        }),
      ).success,
    ).toBe(true);
  });
  it("rounds pin coordinates to about one metre", () => {
    const r = locationsInputSchema.parse(
      valid({
        home: { anchor: { kind: "MAP_POINT", lat: 33.6523456789, lng: 72.9571234567 } },
      }),
    );
    expect(r.home.anchor).toMatchObject({ lat: 33.65235, lng: 72.95712 });
  });
  it("rejects pins outside the Islamabad / Rawalpindi area", () => {
    expect(
      messages(
        valid({ home: { anchor: { kind: "MAP_POINT", lat: 31.52, lng: 74.35 } } }),
      ).join(),
    ).toMatch(/Islamabad/);
  });
  it("needs a start: an anchor or at least one extra sector", () => {
    expect(messages(valid({ home: { regions: [] } })).join()).toMatch(
      /Choose where you start from/,
    );
    expect(
      locationsInputSchema.safeParse(valid({ home: { regions: ["SECTOR_G-14"] } }))
        .success,
    ).toBe(true); // sectors only
  });
  it("needs a campus side: anywhere or specific places", () => {
    expect(messages(valid({ campus: { anywhere: false, places: [] } })).join()).toMatch(
      /Choose where at NUST/,
    );
    expect(
      locationsInputSchema.safeParse(valid({ campus: { anywhere: true } })).success,
    ).toBe(true);
  });
  const withRadius = (radius: unknown) =>
    valid({ home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius } });

  it("accepts every quick-pick distance, 'as far as needed', and any typed distance from 100 m to 30 km", () => {
    for (const radius of [
      200,
      500,
      1000,
      2000,
      3000,
      5000,
      10000,
      "ANY",
      100,
      150,
      1500,
      2750,
      30000,
    ]) {
      expect(
        locationsInputSchema.safeParse(withRadius(radius)).success,
        String(radius),
      ).toBe(true);
    }
  });
  it("always keeps some flexibility: nothing below 100 m, nothing above 30 km, whole metres only", () => {
    expect(messages(withRadius(99)).join()).toMatch(/at least 100 m/);
    expect(messages(withRadius(0)).join()).toMatch(/at least 100 m/);
    expect(messages(withRadius(-50)).join()).toMatch(/at least 100 m/);
    expect(messages(withRadius(30001)).join()).toMatch(/at most 30 km/);
    expect(messages(withRadius(150.5)).join()).toMatch(/whole number/);
  });
  it("defaults the radius to 2 km", () => {
    expect(
      locationsInputSchema.parse(
        valid({ home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" } } }),
      ).home.radiusM,
    ).toBe(2000);
  });
  it("drops duplicates, the anchor sector from the extras, and specifics when 'anywhere' is on", () => {
    const r = locationsInputSchema.parse(
      valid({
        home: {
          anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
          regions: ["SECTOR_G-13/1", "SECTOR_G-14", "SECTOR_G-14"],
        },
        campus: { anywhere: true, places: ["DEPT_SEECS"] },
      }),
    );
    expect(r.home.regionCodes).toEqual(["SECTOR_G-14"]);
    expect(r.campus).toEqual({ anywhere: true, placeCodes: [] });
  });
  it("caps extra sectors and NUST places", () => {
    const many = Array.from({ length: 9 }, (_, i) => `S${i}`);
    expect(messages(valid({ home: { regions: many } })).join()).toMatch(/at most 8/);
    expect(
      messages(
        valid({
          campus: { anywhere: false, places: ["a", "b", "c", "d", "e", "f", "g"] },
        }),
      ).join(),
    ).toMatch(/at most 6/);
  });
  it("ignores a radius when there is no anchor (regions only mean exactly those sectors)", () => {
    expect(
      locationsInputSchema.parse(
        valid({ home: { regions: ["SECTOR_G-14"], radius: 5000 } }),
      ).home.radiusM,
    ).toBe(0);
  });
});

describe("buildLocationRows", () => {
  const norm = (over: Record<string, unknown> = {}) =>
    locationsInputSchema.parse(valid(over));

  it("TO_NUST: home rows are PICKUP (one primary with the radius), campus rows DROPOFF", () => {
    const rows = buildLocationRows("TO_NUST", norm(), places);
    expect(rows.filter((r) => r.role === "PICKUP")).toEqual([
      {
        role: "PICKUP",
        kind: "SECTOR",
        placeId: "p1",
        lat: null,
        lng: null,
        label: null,
        radiusM: 2000,
        isPrimary: true,
      },
      {
        role: "PICKUP",
        kind: "SECTOR",
        placeId: "p2",
        lat: null,
        lng: null,
        label: null,
        radiusM: 0,
        isPrimary: false,
      },
      {
        role: "PICKUP",
        kind: "SECTOR",
        placeId: "p3",
        lat: null,
        lng: null,
        label: null,
        radiusM: 0,
        isPrimary: false,
      },
    ]);
    expect(rows.filter((r) => r.role === "DROPOFF")).toEqual([
      {
        role: "DROPOFF",
        kind: "NUST_DEPARTMENT",
        placeId: "p4",
        lat: null,
        lng: null,
        label: null,
        radiusM: 0,
        isPrimary: false,
      },
    ]);
  });
  it("FROM_NUST swaps the roles", () => {
    const rows = buildLocationRows("FROM_NUST", norm(), places);
    expect(rows.find((r) => r.isPrimary)?.role).toBe("DROPOFF");
    expect(rows.find((r) => r.kind === "NUST_DEPARTMENT")?.role).toBe("PICKUP");
  });
  it("stores exact coordinates only for pins and custom places, never for sectors", () => {
    const pin = buildLocationRows(
      "TO_NUST",
      norm({ home: { anchor: { kind: "MAP_POINT", lat: 33.652, lng: 72.957 } } }),
      places,
    );
    expect(pin.find((r) => r.isPrimary)).toMatchObject({
      kind: "MAP_POINT",
      lat: 33.652,
      lng: 72.957,
      placeId: null,
    });
    const sector = buildLocationRows("TO_NUST", norm(), places);
    expect(sector.every((r) => r.lat === null && r.lng === null)).toBe(true);
  });
  it("uses a single NUST_GENERAL row for 'anywhere at NUST'", () => {
    const rows = buildLocationRows(
      "TO_NUST",
      norm({ campus: { anywhere: true } }),
      places,
    );
    expect(rows.filter((r) => r.role === "DROPOFF")).toEqual([
      {
        role: "DROPOFF",
        kind: "NUST_GENERAL",
        placeId: null,
        lat: null,
        lng: null,
        label: null,
        radiusM: 0,
        isPrimary: false,
      },
    ]);
  });
  it("supports gates, departments and landmarks together", () => {
    const rows = buildLocationRows(
      "TO_NUST",
      norm({ campus: { anywhere: false, places: ["GATE_1", "DEPT_SEECS", "LM_METRO"] } }),
      places,
    );
    expect(rows.filter((r) => r.role === "DROPOFF").map((r) => r.kind)).toEqual([
      "NUST_GATE",
      "NUST_DEPARTMENT",
      "NUST_LANDMARK",
    ]);
  });
  it("has at most one primary row", () => {
    expect(
      buildLocationRows("TO_NUST", norm(), places).filter((r) => r.isPrimary),
    ).toHaveLength(1);
  });
  it("rejects unknown places and places of the wrong kind", () => {
    expect(() =>
      buildLocationRows(
        "TO_NUST",
        norm({ home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_NOPE" } } }),
        places,
      ),
    ).toThrow(/Unknown sector/);
    expect(() =>
      buildLocationRows("TO_NUST", norm({ home: { regions: ["DEPT_SEECS"] } }), places),
    ).toThrow(/Unknown sector/);
    expect(() =>
      buildLocationRows(
        "TO_NUST",
        norm({ campus: { anywhere: false, places: ["SECTOR_G-14"] } }),
        places,
      ),
    ).toThrow(/Unknown NUST place/);
  });
});

describe("describeLocations", () => {
  const withNames = (rows: ReturnType<typeof buildLocationRows>) =>
    rows.map((r) => ({
      ...r,
      place: [...places.values()].find((p) => p.id === r.placeId) ?? null,
    }));
  it("summarises the plan's provider example", () => {
    const rows = withNames(
      buildLocationRows("TO_NUST", locationsInputSchema.parse(valid()), places),
    );
    expect(describeLocations("TO_NUST", rows)).toEqual({
      home: "G-13/1 (within 2 km) + G-13/2, G-14",
      campus: "SEECS",
    });
  });
  it("summarises a pin and 'anywhere' for a trip leaving NUST", () => {
    const rows = withNames(
      buildLocationRows(
        "FROM_NUST",
        locationsInputSchema.parse(
          valid({
            home: {
              anchor: { kind: "CUSTOM", lat: 33.65, lng: 72.96, label: "Sitara Market" },
              radius: "ANY",
            },
            campus: { anywhere: true },
          }),
        ),
        places,
      ),
    );
    expect(describeLocations("FROM_NUST", rows)).toEqual({
      home: "Sitara Market (any distance)",
      campus: "Anywhere at NUST",
    });
  });
  it("returns null with no rows", () => {
    expect(describeLocations("TO_NUST", [])).toBeNull();
  });
});

describe("limits", () => {
  it("are 100 m and 30 km", () => {
    expect(MIN_RADIUS_M).toBe(100);
    expect(MAX_RADIUS_M).toBe(30000);
  });
});

describe("parseDistance (what people type)", () => {
  it("reads metres and kilometres with units", () => {
    expect(parseDistance("150 m")).toBe(150);
    expect(parseDistance("150m")).toBe(150);
    expect(parseDistance("200 meters")).toBe(200);
    expect(parseDistance("1.5 km")).toBe(1500);
    expect(parseDistance("2km")).toBe(2000);
    expect(parseDistance("2,5 km")).toBe(2500);
    expect(parseDistance("3 Kilometres")).toBe(3000);
    expect(parseDistance("  750 M  ")).toBe(750);
  });
  it("guesses the unit when there is none: under 100 means km, otherwise metres", () => {
    expect(parseDistance("2")).toBe(2000);
    expect(parseDistance("2.5")).toBe(2500);
    expect(parseDistance("150")).toBe(150);
    expect(parseDistance("300")).toBe(300);
    expect(parseDistance("100")).toBe(100);
  });
  it("rejects anything that is not a distance", () => {
    for (const bad of [
      "",
      "   ",
      "abc",
      "1.2.3 km",
      "-5 m",
      "5 miles",
      "km",
      "10 m away",
    ]) {
      expect(parseDistance(bad), bad).toBeNull();
    }
  });
  it("feeds the schema: a typed 150 m is accepted, a typed 50 m is refused", () => {
    expect(
      locationsInputSchema.safeParse(
        valid({
          home: {
            anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
            radius: parseDistance("150 m"),
          },
        }),
      ).success,
    ).toBe(true);
    expect(
      locationsInputSchema.safeParse(
        valid({
          home: {
            anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
            radius: parseDistance("50 m"),
          },
        }),
      ).success,
    ).toBe(false);
  });
});

describe("travelHint", () => {
  it("gives seekers a walking time for short distances and a car time for long ones", () => {
    expect(travelHint("FIND", 100)).toBe("about 2 min walk");
    expect(travelHint("FIND", 500)).toBe("about 8 min walk");
    expect(travelHint("FIND", 2000)).toBe("about 33 min walk");
    expect(travelHint("FIND", 5000)).toBe("about 16 min by car");
  });
  it("always gives providers a driving time", () => {
    expect(travelHint("OFFER", 500)).toBe("about 2 min drive");
    expect(travelHint("OFFER", 2000)).toBe("about 6 min drive");
  });
  it("has no hint for 'as far as needed'", () => {
    expect(travelHint("FIND", "ANY")).toBeNull();
    expect(travelHint("OFFER", "ANY")).toBeNull();
  });
});

describe("sectors: only these, or a distance around each", () => {
  const norm = (home: Record<string, unknown>) =>
    locationsInputSchema.parse({ home, campus: { anywhere: true } });

  it("EXACT (default) means only the chosen sectors", () => {
    const r = norm({
      anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
      radius: 2000,
      regions: ["SECTOR_G-14"],
    });
    expect(r.home.regionRadiusM).toBe(0);
    expect(r.home.radiusM).toBe(2000);
  });
  it("RADIUS applies the same distance automatically around every chosen sector", () => {
    const r = norm({
      anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
      radius: 1500,
      regions: ["SECTOR_G-14"],
      regionMode: "RADIUS",
    });
    expect(r.home.regionRadiusM).toBe(1500);
    expect(r.home.radiusM).toBe(1500);
  });
  it("RADIUS works with sectors only (no main point) and with 'as far as needed'", () => {
    expect(
      norm({ regions: ["SECTOR_G-14"], radius: 800, regionMode: "RADIUS" }).home,
    ).toMatchObject({ radiusM: 0, regionRadiusM: 800 });
    expect(
      norm({ regions: ["SECTOR_G-14"], radius: "ANY", regionMode: "RADIUS" }).home
        .regionRadiusM,
    ).toBeNull();
  });
  it("rows carry the distance: sector rows get it only in RADIUS mode", () => {
    const rows = (mode: string) =>
      buildLocationRows(
        "TO_NUST",
        norm({
          anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
          radius: 1500,
          regions: ["SECTOR_G-13/2", "SECTOR_G-14"],
          regionMode: mode,
        }),
        places,
      );
    expect(
      rows("EXACT")
        .filter((r) => !r.isPrimary && r.role === "PICKUP")
        .map((r) => r.radiusM),
    ).toEqual([0, 0]);
    expect(
      rows("RADIUS")
        .filter((r) => !r.isPrimary && r.role === "PICKUP")
        .map((r) => r.radiusM),
    ).toEqual([1500, 1500]);
    expect(rows("RADIUS").find((r) => r.isPrimary)?.radiusM).toBe(1500);
  });
  it("summarises the area around each sector", () => {
    const rows = buildLocationRows(
      "TO_NUST",
      norm({
        anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
        radius: 1500,
        regions: ["SECTOR_G-13/2", "SECTOR_G-14"],
        regionMode: "RADIUS",
      }),
      places,
    ).map((r) => ({
      ...r,
      place: [...places.values()].find((p) => p.id === r.placeId) ?? null,
    }));
    expect(describeLocations("TO_NUST", rows)?.home).toBe(
      "G-13/1 (within 1.5 km) + G-13/2, G-14 (each within 1.5 km)",
    );
  });
});
