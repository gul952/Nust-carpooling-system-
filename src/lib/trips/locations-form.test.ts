import { describe, expect, it } from "vitest";
import { locationsInputSchema } from "./locations";
import {
  effectiveRadius,
  emptyLocationsState,
  locationsStateFromRows,
  stateToLocationsPayload,
} from "./locations-form";

const row = (over: Record<string, unknown>) => ({
  role: "PICKUP" as const,
  kind: "SECTOR",
  lat: null,
  lng: null,
  label: null,
  radiusM: 0,
  isPrimary: false,
  place: { code: "SECTOR_G-14" },
  ...over,
});

describe("effectiveRadius", () => {
  it("uses the quick pick unless the student typed something", () => {
    expect(effectiveRadius({ radius: 1000, customText: null })).toBe(1000);
    expect(effectiveRadius({ radius: "ANY", customText: null })).toBe("ANY");
    expect(effectiveRadius({ radius: 1000, customText: "150 m" })).toBe(150);
    expect(effectiveRadius({ radius: 1000, customText: "1.5 km" })).toBe(1500);
  });
  it("turns unreadable text into 0 so validation shows a clear message", () => {
    expect(effectiveRadius({ radius: 1000, customText: "soon" })).toBe(0);
    const s = {
      ...emptyLocationsState(),
      sectorCode: "SECTOR_G-13/1",
      customText: "soon",
    };
    expect(locationsInputSchema.safeParse(stateToLocationsPayload(s)).success).toBe(
      false,
    );
  });
});

describe("state round trip with the new options", () => {
  it("restores a typed distance that is not a quick pick", () => {
    const s = locationsStateFromRows("TO_NUST", [
      row({ place: { code: "SECTOR_G-13/1" }, isPrimary: true, radiusM: 150 }),
    ]);
    expect(s).toMatchObject({ radius: 150, customText: "150 m" });
    const k = locationsStateFromRows("TO_NUST", [
      row({ place: { code: "SECTOR_G-13/1" }, isPrimary: true, radiusM: 2750 }),
    ]);
    expect(k).toMatchObject({ radius: 2750, customText: "2.75 km" });
  });
  it("shows quick picks as quick picks (200 m is one now)", () => {
    for (const m of [200, 500, 2000]) {
      const s = locationsStateFromRows("TO_NUST", [row({ isPrimary: true, radiusM: m })]);
      expect(s.customText).toBeNull();
      expect(s.radius).toBe(m);
    }
  });
  it("restores the sector mode: a distance on extra sectors means 'around each'", () => {
    const only = locationsStateFromRows("TO_NUST", [
      row({ isPrimary: true, radiusM: 2000, place: { code: "SECTOR_G-13/1" } }),
      row({ radiusM: 0 }),
    ]);
    expect(only.regionMode).toBe("EXACT");
    const around = locationsStateFromRows("TO_NUST", [
      row({ isPrimary: true, radiusM: 2000, place: { code: "SECTOR_G-13/1" } }),
      row({ radiusM: 2000 }),
    ]);
    expect(around.regionMode).toBe("RADIUS");
  });
  it("restores a sectors-only trip with a distance around each sector", () => {
    const s = locationsStateFromRows("TO_NUST", [
      row({ radiusM: 800 }),
      row({ radiusM: 800, place: { code: "SECTOR_G-13/1" } }),
    ]);
    expect(s).toMatchObject({ regionMode: "RADIUS", radius: 800, customText: "800 m" });
    expect(s.regions).toEqual(["SECTOR_G-14", "SECTOR_G-13/1"]);
  });
  it("sends the sector mode to the API", () => {
    const s = {
      ...emptyLocationsState(),
      sectorCode: "SECTOR_G-13/1",
      regions: ["SECTOR_G-14"],
      regionMode: "RADIUS" as const,
    };
    expect(stateToLocationsPayload(s).home).toMatchObject({
      regionMode: "RADIUS",
      radius: 2000,
    });
  });
});
