import { describe, expect, it } from "vitest";
import {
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
    expect(radiusLabel(500)).toBe("500 m");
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
  it("accepts every radius option including 'as far as needed', and rejects others", () => {
    for (const radius of [500, 1000, 2000, 3000, 5000, 10000, "ANY"]) {
      expect(
        locationsInputSchema.safeParse(
          valid({
            home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius },
          }),
        ).success,
      ).toBe(true);
    }
    expect(
      locationsInputSchema.safeParse(
        valid({
          home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 1500 },
        }),
      ).success,
    ).toBe(false);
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
