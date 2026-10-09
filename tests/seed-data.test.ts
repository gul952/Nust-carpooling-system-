import { describe, expect, it } from "vitest";
import {
  DEPARTMENTS,
  NUST_CAMPUS_CENTER,
  PLACES,
  REGION_BOUNDS,
  RETIRED_PLACE_CODES,
} from "../prisma/seed-data";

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

  it("has the mapped gates (1, 2, 4, 10) and no invented ones", () => {
    const gates = PLACES.filter((p) => p.kind === "NUST_GATE").map((p) => p.code);
    expect(gates.sort()).toEqual(["GATE_1", "GATE_10", "GATE_2", "GATE_4"]);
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
