import { describe, expect, it } from "vitest";
import {
  DEPARTMENTS,
  NUST_CAMPUS_CENTER,
  PLACES,
  REGION_BOUNDS,
  RETIRED_PLACE_CODES,
} from "../prisma/seed-data";
import { NUST_EXTRA_PLACES } from "../prisma/seed-nust-places";

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 92.5);

describe("seed data integrity", () => {
  it("has unique place codes", () => {
    const codes = PLACES.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("has unique department codes and an OTHER fallback", () => {
    const codes = DEPARTMENTS.map((d) => d.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toContain("OTHER");
    expect(codes).toContain("SEECS");
  });

  it("keeps every place inside the Islamabad/Rawalpindi bounds", () => {
    for (const p of PLACES) {
      expect(p.lat, p.code).toBeGreaterThan(REGION_BOUNDS.minLat);
      expect(p.lat, p.code).toBeLessThan(REGION_BOUNDS.maxLat);
      expect(p.lng, p.code).toBeGreaterThan(REGION_BOUNDS.minLng);
      expect(p.lng, p.code).toBeLessThan(REGION_BOUNDS.maxLng);
    }
  });

  it("includes the sectors the plan names, with sub-sectors", () => {
    const names = PLACES.filter((p) => p.kind === "SECTOR").map((p) => p.name);
    for (const n of [
      "H-12",
      "G-13",
      "G-13/1",
      "G-13/2",
      "G-13/3",
      "G-13/4",
      "G-14",
      "G-14/1",
      "G-14/4",
    ]) {
      expect(names, n).toContain(n);
    }
  });
});

describe("NUST campus places", () => {
  const campus = PLACES.filter((p) => p.kind !== "SECTOR");

  it("has the mapped gates (1, 2, 4, 10, 15, 16) and no invented ones", () => {
    // Every gate here is a named gate in OpenStreetMap; do not add one from memory.
    const gates = PLACES.filter((p) => p.kind === "NUST_GATE").map((p) => p.code);
    expect(gates.sort()).toEqual([
      "GATE_1",
      "GATE_10",
      "GATE_15",
      "GATE_16",
      "GATE_2",
      "GATE_4",
    ]);
  });

  it("has a place for every H-12 school the plan mentions", () => {
    for (const d of ["SEECS", "NBS", "S3H", "SMME", "SCEE", "SADA", "SNS", "ASAB"]) {
      expect(
        PLACES.some((p) => p.code === `DEPT_${d}`),
        d,
      ).toBe(true);
    }
  });

  it("does not place colleges from other cities on the H-12 campus", () => {
    for (const d of ["CAE", "MCS", "CEME"]) {
      expect(
        PLACES.some((p) => p.code === `DEPT_${d}`),
        d,
      ).toBe(false);
    }
  });

  it("only has department places that exist as departments", () => {
    const codes = new Set(DEPARTMENTS.map((d) => d.code));
    for (const p of PLACES.filter((x) => x.kind === "NUST_DEPARTMENT")) {
      expect(codes.has(p.name), p.code).toBe(true);
    }
  });

  it("keeps every campus place within 2 km of the campus centre", () => {
    for (const p of campus) expect(km(p, NUST_CAMPUS_CENTER), p.code).toBeLessThan(2);
  });

  it("includes key landmarks for pickup and drop-off", () => {
    for (const c of ["LM_CENTRAL_LIBRARY", "LM_HQ", "LM_METRO", "LM_C1", "LM_C2"]) {
      expect(
        PLACES.some((p) => p.code === c),
        c,
      ).toBe(true);
    }
  });

  it("never re-creates a retired place code", () => {
    for (const code of RETIRED_PLACE_CODES) {
      expect(
        PLACES.some((p) => p.code === code),
        code,
      ).toBe(false);
    }
  });
});

describe("verification flags", () => {
  it("marks only the G-14/1 to G-14/3 estimates as unverified", () => {
    const unverified = PLACES.filter((p) => !p.verified).map((p) => p.code);
    expect(unverified.sort()).toEqual([
      "SECTOR_G-14/1",
      "SECTOR_G-14/2",
      "SECTOR_G-14/3",
    ]);
  });
});

describe("the extra NUST places curated from OpenStreetMap", () => {
  const extra = NUST_EXTRA_PLACES;
  const norm = (n: string) =>
    n
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  it("adds a substantial list, all marked as taken from OpenStreetMap data", () => {
    expect(extra.length).toBeGreaterThanOrEqual(60);
    for (const p of extra) expect(p.verified, p.code).toBe(true);
  });

  it("only uses campus kinds, never a department (those must match real departments)", () => {
    for (const p of extra)
      expect(["NUST_LANDMARK", "NUST_GATE"], p.code).toContain(p.kind);
  });

  it("has unique codes and unique names across the whole list", () => {
    const all = PLACES.filter((p) => p.kind !== "SECTOR");
    expect(new Set(all.map((p) => p.code)).size).toBe(all.length);
    expect(new Set(all.map((p) => norm(p.name))).size).toBe(all.length);
  });

  it("keeps every extra place on or next to the campus", () => {
    for (const p of extra) {
      const north = p.name.includes("Metro Bus Station") ? 33.66 : 33.653;
      expect(p.lat, p.code).toBeGreaterThanOrEqual(33.632);
      expect(p.lat, p.code).toBeLessThanOrEqual(north);
      expect(p.lng, p.code).toBeGreaterThanOrEqual(72.981);
      expect(p.lng, p.code).toBeLessThanOrEqual(73.001);
    }
  });

  it("has plain, readable names (no markup, no stray characters, sensible length)", () => {
    for (const p of extra) {
      expect(p.name, p.code).toMatch(/^[A-Za-z0-9 ()&',.\-/]+$/);
      expect(p.name.length, p.code).toBeGreaterThan(2);
      expect(p.name.length, p.code).toBeLessThanOrEqual(60);
      expect(p.name, p.code).toBe(p.name.trim());
    }
  });

  it("covers what students actually name: hostels, food, sport, institutes and the library area", () => {
    const names = extra.map((p) => p.name).join("|");
    for (const word of [
      "Hostel",
      "Mess",
      "Cafe",
      "Ground",
      "Court",
      "Swimming Pool",
      "RIMMS",
      "IAEC",
      "Masjid",
    ])
      expect(names, word).toContain(word);
  });

  it("leaves out roads, car parks, lawns and private housing", () => {
    for (const p of extra)
      expect(p.name, p.code).not.toMatch(
        /street|road|avenue|parking|\blawn\b(?! tennis)|apartment|residences|plaza|tower/i,
      );
  });
});
