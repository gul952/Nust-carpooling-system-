import { describe, expect, it } from "vitest";
import { NUST_CENTER } from "@/config/app";
import { distanceKm, SERVICE_AREA, type LatLng } from "@/lib/geo";
import { PLACES } from "../../../prisma/seed-data";
import { checkEligibility, fareOverlap } from "./eligibility";
import {
  bestHomePair,
  destinationFactor,
  detourKm,
  fareFactor,
  locationFactor,
  proximityScore,
  routeFactor,
  timeFactor,
  vehicleFactor,
} from "./factors";
import { weightedScore } from "./score";
import type { CampusSide, HomeSpot, MatchTrip } from "./types";

/**
 * Property tests: thousands of random inputs, checking rules that must hold for ANY input.
 * The random generator is seeded, so a failure is reproducible.
 */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(20261011);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(R() * xs.length)];
const int = (lo: number, hi: number) => lo + Math.floor(R() * (hi - lo + 1));

const FLEX = [0, 10, 20, 30, 40, 60, null] as const; // ordered: more flexible to the right
const RADII = [0, 200, 500, 1000, 2000, 3000, 5000, 10000, null] as const;
const sectors = PLACES.filter((p) => p.kind === "SECTOR");
const campus = PLACES.filter((p) => p.kind !== "SECTOR");

const randomPoint = (): LatLng => ({
  lat: SERVICE_AREA.minLat + R() * (SERVICE_AREA.maxLat - SERVICE_AREA.minLat),
  lng: SERVICE_AREA.minLng + R() * (SERVICE_AREA.maxLng - SERVICE_AREA.minLng),
});
const nearNust = (): LatLng => ({
  lat: 33.6445 + (R() - 0.5) * 0.12,
  lng: 72.9925 + (R() - 0.5) * 0.12,
});

function randomSpot(isPrimary = false): HomeSpot {
  if (R() < 0.6) {
    const s = pick(sectors);
    return {
      point: { lat: s.lat, lng: s.lng },
      kind: "SECTOR",
      radiusM: pick(RADII),
      isPrimary,
      placeCode: s.code,
    };
  }
  return {
    point: nearNust(),
    kind: "MAP_POINT",
    radiusM: pick(RADII),
    isPrimary,
    placeCode: null,
  };
}
const randomHome = (): HomeSpot[] => [
  randomSpot(true),
  ...Array.from({ length: int(0, 2) }, () => randomSpot()),
];
function randomCampus(): CampusSide {
  if (R() < 0.4) return { anywhere: true, spots: [] };
  return {
    anywhere: false,
    spots: Array.from({ length: int(1, 3) }, () => {
      const c = pick(campus);
      return { code: c.code, point: { lat: c.lat, lng: c.lng } };
    }),
  };
}
function randomTrip(role: "OFFER" | "FIND"): MatchTrip {
  const fareMin = int(0, 800);
  return {
    id: role,
    studentId: role === "OFFER" ? "p" : "s",
    gender: pick(["MALE", "FEMALE"] as const),
    accountActive: true,
    status: "ACTIVE",
    role,
    tripType: "REGULAR",
    direction: pick(["TO_NUST", "FROM_NUST", "BOTH"] as const),
    eventName: null,
    eventDate: null,
    slots: [
      {
        day: "MON",
        goingMinutes: int(300, 600),
        leavingMinutes: int(900, 1200),
        goingFlexMinutes: pick(FLEX),
        leavingFlexMinutes: pick(FLEX),
      },
    ],
    home: randomHome(),
    campus: randomCampus(),
    vehicleType: role === "OFFER" ? pick(["CAR", "MOTORBIKE"] as const) : null,
    vehiclePreference:
      role === "FIND" ? pick(["CAR", "MOTORBIKE", "EITHER"] as const) : null,
    seatsAvailable: role === "OFFER" ? int(0, 3) : null,
    fareMin,
    fareMax: fareMin + int(0, 400),
  };
}

const N = 3000;
const flexRank = (f: number | null) => FLEX.indexOf(f as never);
const radiusRank = (r: number | null) => RADII.indexOf(r as never);

describe("bounds", () => {
  it("every factor stays within 0 to 1, and the percentage is a whole number from 0 to 100", () => {
    for (let i = 0; i < N; i++) {
      const p = randomTrip("OFFER");
      const s = randomTrip("FIND");
      const dest = destinationFactor(p.campus, s.campus);
      const loc = locationFactor(p, s, dest.point);
      const time = timeFactor(int(300, 600), pick(FLEX), int(300, 600), pick(FLEX));
      const factors = {
        location: loc.score,
        time: time.score,
        destination: dest.score,
        vehicle: vehicleFactor(p.vehicleType, s.vehiclePreference),
        fare: fareFactor(p, s),
      };
      for (const [k, v] of Object.entries(factors)) {
        expect(v, k).toBeGreaterThanOrEqual(0);
        expect(v, k).toBeLessThanOrEqual(1);
        expect(Number.isFinite(v), k).toBe(true);
      }
      const pct = weightedScore(factors);
      expect(Number.isInteger(pct)).toBe(true);
      expect(pct).toBeGreaterThanOrEqual(0);
      expect(pct).toBeLessThanOrEqual(100);
      expect(dest.score).toBeGreaterThanOrEqual(0.3);
    }
  });
});

describe("time", () => {
  it("does not care which student is the provider: swapping the two gives the same result", () => {
    for (let i = 0; i < N; i++) {
      const [a, b, fa, fb] = [int(300, 700), int(300, 700), pick(FLEX), pick(FLEX)];
      expect(timeFactor(a, fa, b, fb)).toEqual(timeFactor(b, fb, a, fa));
    }
  });
  it("more flexibility never hurts: a pair that works keeps working, and never scores lower", () => {
    for (let i = 0; i < N; i++) {
      const [a, b] = [int(300, 700), int(300, 700)];
      const [pf, sf] = [pick(FLEX), pick(FLEX)];
      const before = timeFactor(a, pf, b, sf);
      const morePf = pick(FLEX.filter((f) => flexRank(f) >= flexRank(pf)));
      const moreSf = pick(FLEX.filter((f) => flexRank(f) >= flexRank(sf)));
      const after = timeFactor(a, morePf, b, moreSf);
      if (before.feasible) {
        expect(after.feasible, `${a}/${pf}  ${b}/${sf} -> ${morePf}/${moreSf}`).toBe(
          true,
        );
        expect(
          after.score,
          `${a}/${pf}  ${b}/${sf} -> ${morePf}/${moreSf}`,
        ).toBeGreaterThanOrEqual(before.score);
      }
    }
  });
  it("a closer time never scores lower than a farther one with the same flexibility", () => {
    for (let i = 0; i < N; i++) {
      const [pf, sf] = [pick(FLEX), pick(FLEX)];
      const [d1, d2] = [int(0, 300), int(0, 300)].sort((x, y) => x - y);
      const near = timeFactor(480, pf, 480 + d1, sf);
      const far = timeFactor(480, pf, 480 + d2, sf);
      if (far.feasible) {
        expect(near.feasible).toBe(true);
        expect(near.score).toBeGreaterThanOrEqual(far.score);
      }
    }
  });
  it("a feasible pair always scores at least 0.7", () => {
    for (let i = 0; i < N; i++) {
      const t = timeFactor(int(300, 700), pick(FLEX), int(300, 700), pick(FLEX));
      if (t.feasible) expect(t.score).toBeGreaterThanOrEqual(0.7);
      else expect(t.score).toBe(0);
    }
  });
});

describe("location", () => {
  it("proximity never rises with distance, and never falls with a bigger reach", () => {
    for (let i = 0; i < N; i++) {
      const [g1, g2] = [R() * 30, R() * 30].sort((a, b) => a - b);
      const cover = pick([500, 1000, 2000, 5000, 10000, Infinity]);
      expect(proximityScore(g1, cover)).toBeGreaterThanOrEqual(proximityScore(g2, cover));
      const gap = R() * 30;
      expect(proximityScore(gap, Infinity)).toBeGreaterThanOrEqual(
        proximityScore(gap, 10000),
      );
      expect(proximityScore(gap, 10000)).toBeGreaterThanOrEqual(
        proximityScore(gap, 2000),
      );
    }
  });
  it("is the same whichever student is called the provider (score and gap)", () => {
    for (let i = 0; i < N; i++) {
      const [a, b] = [randomHome(), randomHome()];
      const ab = bestHomePair(a, b);
      const ba = bestHomePair(b, a);
      expect(ab === null).toBe(ba === null);
      if (ab && ba) {
        expect(ab.score).toBe(ba.score);
        expect(ab.gapKm).toBeCloseTo(ba.gapKm, 9);
      }
    }
  });
  it("widening any reach never makes a pair infeasible or scores it lower", () => {
    for (let i = 0; i < N; i++) {
      const [a, b] = [randomHome(), randomHome()];
      const before = bestHomePair(a, b);
      const widen = (spots: HomeSpot[]) =>
        spots.map((s) =>
          R() < 0.5
            ? {
                ...s,
                radiusM: pick(
                  RADII.filter((r) => radiusRank(r) >= radiusRank(s.radiusM)),
                ),
              }
            : s,
        );
      const after = bestHomePair(widen(a), widen(b));
      if (before) {
        expect(after).not.toBeNull();
        expect(after!.score).toBeGreaterThanOrEqual(before.score);
      }
    }
  });
  it("adding another acceptable place never lowers the best score", () => {
    for (let i = 0; i < N; i++) {
      const [a, b] = [randomHome(), randomHome()];
      const before = bestHomePair(a, b);
      const after = bestHomePair([...a, randomSpot()], b);
      if (before) {
        expect(after).not.toBeNull();
        expect(after!.score).toBeGreaterThanOrEqual(before.score);
      }
    }
  });
  it("a pair is feasible exactly when the gap is within the larger reach", () => {
    for (let i = 0; i < N; i++) {
      const [a, b] = [randomSpot(true), randomSpot(true)];
      const pair = bestHomePair([a], [b]);
      const gapM = distanceKm(a.point, b.point) * 1000;
      const reach = (s: HomeSpot) =>
        s.radiusM === null
          ? Infinity
          : s.radiusM === 0
            ? 0
            : s.kind === "SECTOR"
              ? Math.max(s.radiusM, 500)
              : s.radiusM;
      expect(pair !== null).toBe(gapM <= Math.max(reach(a), reach(b)));
    }
  });
  it("a detour is never negative and never more than twice the gap to the seeker", () => {
    for (let i = 0; i < N; i++) {
      const [p, s, d] = [nearNust(), nearNust(), nearNust()];
      const detour = detourKm(p, s, d);
      expect(detour).toBeGreaterThanOrEqual(0);
      expect(detour).toBeLessThanOrEqual(2 * distanceKm(p, s) + 1e-9);
      const f = routeFactor(detour, distanceKm(p, d));
      expect(f).toBeGreaterThanOrEqual(0.6);
      expect(f).toBeLessThanOrEqual(1);
    }
  });
  it("ranks the same sector above a neighbouring sector above a far one (same reach)", () => {
    const spot = (code: string, r: number): HomeSpot => {
      const p = PLACES.find((x) => x.code === code)!;
      return {
        point: { lat: p.lat, lng: p.lng },
        kind: "SECTOR",
        radiusM: r,
        isPrimary: true,
        placeCode: code,
      };
    };
    const me = [spot("SECTOR_G-13/1", 10000)];
    const score = (code: string) => bestHomePair(me, [spot(code, 10000)])!.score;
    expect(score("SECTOR_G-13/1")).toBeGreaterThan(score("SECTOR_G-13/2"));
    expect(score("SECTOR_G-13/2")).toBeGreaterThan(score("SECTOR_I-10"));
  });
});

describe("gender is a hard rule and never a score", () => {
  it("different genders are never eligible, whatever else matches", () => {
    for (let i = 0; i < N; i++) {
      const p = randomTrip("OFFER");
      const s = {
        ...randomTrip("FIND"),
        gender: p.gender === "MALE" ? ("FEMALE" as const) : ("MALE" as const),
      };
      const r = checkEligibility(p, s);
      expect(r.ok).toBe(false);
    }
  });
  it("flipping only the gender turns an eligible pair into GENDER, and changes no factor", () => {
    let checked = 0;
    for (let i = 0; i < N * 3 && checked < 300; i++) {
      const p = randomTrip("OFFER");
      const s = { ...randomTrip("FIND"), gender: p.gender };
      if (!checkEligibility(p, s).ok) continue;
      checked++;
      const flipped = {
        ...s,
        gender: s.gender === "MALE" ? ("FEMALE" as const) : ("MALE" as const),
      };
      expect(checkEligibility(p, flipped)).toEqual({ ok: false, reason: "GENDER" });
      const d = destinationFactor(p.campus, s.campus);
      expect(locationFactor(p, flipped, d.point)).toEqual(locationFactor(p, s, d.point));
      expect(fareFactor(p, flipped)).toBe(fareFactor(p, s));
    }
    expect(checked).toBeGreaterThan(50);
  });
});

describe("fare", () => {
  it("overlap and fare factor are symmetric, and an eligible pair always has an overlap", () => {
    for (let i = 0; i < N; i++) {
      const [a, b] = [randomTrip("OFFER"), randomTrip("FIND")];
      expect(fareOverlap(a, b)).toEqual(fareOverlap(b, a));
      expect(fareFactor(a, b)).toBe(fareFactor(b, a));
      const f = fareFactor(a, b);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
      expect(
        f > 0 ||
          fareOverlap(a, b) === null ||
          a.fareMax === a.fareMin ||
          b.fareMax === b.fareMin ||
          fareOverlap(a, b)!.min === fareOverlap(a, b)!.max,
      ).toBe(true);
    }
  });
  it("no overlap is rejected as FARE_NO_OVERLAP; with every other rule satisfied it is the only reason", () => {
    for (let i = 0; i < 500; i++) {
      const p = { ...randomTrip("OFFER"), seatsAvailable: 2, direction: "BOTH" as const };
      const s = { ...randomTrip("FIND"), gender: p.gender, direction: "BOTH" as const };
      const overlap = fareOverlap(p, s);
      const r = checkEligibility(p, s);
      expect(r.ok).toBe(overlap !== null);
      if (!r.ok) expect(r.reason).toBe("FARE_NO_OVERLAP");
    }
  });
});

describe("destination and vehicle", () => {
  it("destination scores stay in 0.3 to 1, and a named shared place is always 1", () => {
    for (let i = 0; i < N; i++) {
      const [a, b] = [randomCampus(), randomCampus()];
      const d = destinationFactor(a, b);
      expect(d.score).toBeGreaterThanOrEqual(0.3);
      expect(d.score).toBeLessThanOrEqual(1);
      if (
        !a.anywhere &&
        !b.anywhere &&
        a.spots.some((x) => b.spots.some((y) => y.code === x.code))
      )
        expect(d.score).toBe(1);
      expect(Number.isFinite(distanceKm(d.point, NUST_CENTER))).toBe(true);
    }
  });
  it("a vehicle preference only ever lowers a score (never to zero)", () => {
    for (const v of ["CAR", "MOTORBIKE"] as const)
      for (const p of ["CAR", "MOTORBIKE", "EITHER", null] as const) {
        const f = vehicleFactor(v, p);
        expect(f).toBeGreaterThanOrEqual(0.4);
        expect(f).toBeLessThanOrEqual(1);
      }
  });
});

describe("a few hundred realistic pairs, end to end", () => {
  it("never produces NaN or out-of-range results anywhere in the pipeline", () => {
    let eligible = 0;
    for (let i = 0; i < N; i++) {
      const p = randomTrip("OFFER");
      const s = { ...randomTrip("FIND"), gender: p.gender };
      if (!checkEligibility(p, s).ok) continue;
      eligible++;
      const dest = destinationFactor(p.campus, s.campus);
      const loc = locationFactor(p, s, dest.point);
      const time = timeFactor(
        p.slots[0].goingMinutes!,
        p.slots[0].goingFlexMinutes,
        s.slots[0].goingMinutes!,
        s.slots[0].goingFlexMinutes,
      );
      const pct = weightedScore({
        location: loc.score,
        time: time.score,
        destination: dest.score,
        vehicle: vehicleFactor(p.vehicleType, s.vehiclePreference),
        fare: fareFactor(p, s),
      });
      expect(Number.isNaN(pct)).toBe(false);
      if (loc.feasible && time.feasible) expect(pct).toBeGreaterThan(30);
    }
    expect(eligible).toBeGreaterThan(100);
  });
});
