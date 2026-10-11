import { describe, expect, it } from "vitest";
import { distanceKm, inServiceArea, nearestPlace } from "./geo";

const G13_1 = { lat: 33.64532, lng: 72.9611 };
const G13_2 = { lat: 33.65136, lng: 72.95695 };
const H12 = { lat: 33.64373, lng: 72.99198 };

describe("distanceKm", () => {
  it("is zero for the same point and symmetric", () => {
    expect(distanceKm(H12, H12)).toBe(0);
    expect(distanceKm(G13_1, H12)).toBeCloseTo(distanceKm(H12, G13_1), 9);
  });
  it("matches known distances: one degree of latitude is about 111 km", () => {
    expect(distanceKm({ lat: 33, lng: 73 }, { lat: 34, lng: 73 })).toBeCloseTo(111.19, 1);
  });
  it("measures adjacent sectors at roughly a kilometre", () => {
    const d = distanceKm(G13_1, G13_2);
    expect(d).toBeGreaterThan(0.5);
    expect(d).toBeLessThan(1.5);
  });
  it("measures G-13/1 to NUST H-12 at a few kilometres", () => {
    const d = distanceKm(G13_1, H12);
    expect(d).toBeGreaterThan(2.5);
    expect(d).toBeLessThan(4);
  });
});

describe("nearestPlace", () => {
  const places = [
    { name: "G-13/1", ...G13_1 },
    { name: "G-13/2", ...G13_2 },
    { name: "H-12", ...H12 },
  ];
  it("finds the closest place", () => {
    expect(nearestPlace({ lat: 33.652, lng: 72.957 }, places)?.place.name).toBe("G-13/2");
    expect(nearestPlace({ lat: 33.6437, lng: 72.992 }, places)?.place.name).toBe("H-12");
  });
  it("returns null with no places", () => {
    expect(nearestPlace(H12, [])).toBeNull();
  });
});

describe("inServiceArea", () => {
  it("accepts Islamabad and Rawalpindi points and rejects far-away ones", () => {
    expect(inServiceArea(H12)).toBe(true);
    expect(inServiceArea({ lat: 33.5651, lng: 73.0169 })).toBe(true); // Rawalpindi
    expect(inServiceArea({ lat: 31.5204, lng: 74.3587 })).toBe(false); // Lahore
    expect(inServiceArea({ lat: 0, lng: 0 })).toBe(false);
  });
});
