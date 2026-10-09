import { describe, expect, it } from "vitest";
import { DEPARTMENTS, PLACES, REGION_BOUNDS } from "../prisma/seed-data";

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

  it("includes every sector the plan names, with sub-sectors", () => {
    const names = PLACES.filter((p) => p.kind === "SECTOR").map((p) => p.name);
    for (const n of [
      "H-12",
      "G-13/1",
      "G-13/2",
      "G-13/3",
      "G-13/4",
      "G-14/1",
      "G-14/4",
    ]) {
      expect(names, n).toContain(n);
    }
  });

  it("has a gate and a department place for NUST drop-offs", () => {
    expect(PLACES.some((p) => p.kind === "NUST_GATE")).toBe(true);
    expect(PLACES.some((p) => p.code === "DEPT_SEECS")).toBe(true);
  });

  it("keeps NUST department places within 1 km of campus centre", () => {
    const centre = { lat: 33.6425, lng: 72.993 };
    for (const p of PLACES.filter(
      (x) => x.kind === "NUST_DEPARTMENT" || x.kind === "NUST_GATE",
    )) {
      const dKm = Math.hypot((p.lat - centre.lat) * 111, (p.lng - centre.lng) * 92.5);
      expect(dKm, p.code).toBeLessThan(1);
    }
  });
});
