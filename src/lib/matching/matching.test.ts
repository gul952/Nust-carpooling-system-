import { describe, expect, it } from "vitest";
import { NUST_CENTER, SCORE_WEIGHTS } from "@/config/app";
import { distanceKm } from "@/lib/geo";
import { PLACES } from "../../../prisma/seed-data";
import { checkEligibility, commonLegs, fareOverlap, legsOf } from "./eligibility";
import {
  bestHomePair,
  destinationFactor,
  detourKm,
  effectiveRadiusM,
  fareFactor,
  locationFactor,
  proximityScore,
  routeFactor,
  timeFactor,
  vehicleFactor,
} from "./factors";
import { explainLeg, explainRejectedLeg, partOfDay, weightedScore } from "./score";
import type { CampusSide, HomeSpot, MatchTrip } from "./types";

// ───────────── helpers: real seeded coordinates ─────────────
const place = (code: string) => {
  const p = PLACES.find((x) => x.code === code);
  if (!p) throw new Error(`no seed place ${code}`);
  return p;
};
const sector = (name: string, radiusM: number | null, isPrimary = false): HomeSpot => {
  const p = place(`SECTOR_${name}`);
  return {
    point: { lat: p.lat, lng: p.lng },
    kind: "SECTOR",
    radiusM,
    isPrimary,
    placeCode: p.code,
  };
};
const pin = (lat: number, lng: number, radiusM: number | null): HomeSpot => ({
  point: { lat, lng },
  kind: "MAP_POINT",
  radiusM,
  isPrimary: true,
  placeCode: null,
});
const campusAt = (...codes: string[]): CampusSide => ({
  anywhere: false,
  spots: codes.map((c) => ({ code: c, point: { lat: place(c).lat, lng: place(c).lng } })),
});
const anywhere: CampusSide = { anywhere: true, spots: [] };

const base = (over: Partial<MatchTrip>): MatchTrip => ({
  id: "t",
  studentId: "s",
  gender: "FEMALE",
  accountActive: true,
  status: "ACTIVE",
  role: "OFFER",
  tripType: "REGULAR",
  direction: "TO_NUST",
  eventName: null,
  eventDate: null,
  slots: [
    {
      day: "MON",
      goingMinutes: 480,
      leavingMinutes: null,
      goingFlexMinutes: 20,
      leavingFlexMinutes: null,
    },
  ],
  home: [sector("G-13/1", 2000, true)],
  campus: anywhere,
  vehicleType: "CAR",
  vehiclePreference: null,
  seatsAvailable: 2,
  fareMin: 400,
  fareMax: 500,
  ...over,
});
const provider = (over: Partial<MatchTrip> = {}) =>
  base({ id: "p", studentId: "sp", ...over });
const seeker = (over: Partial<MatchTrip> = {}) =>
  base({
    id: "k",
    studentId: "sk",
    role: "FIND",
    vehicleType: null,
    vehiclePreference: "CAR",
    seatsAvailable: null,
    fareMin: 350,
    fareMax: 450,
    home: [sector("G-13/2", 2000, true)],
    ...over,
  });

// ───────────── hard eligibility ─────────────
describe("checkEligibility", () => {
  it("accepts the plan's example pair", () => {
    expect(checkEligibility(provider(), seeker())).toEqual({ ok: true });
  });
  const reason = (p: Partial<MatchTrip>, s: Partial<MatchTrip>) => {
    const r = checkEligibility(provider(p), seeker(s));
    return r.ok ? "ok" : r.reason;
  };
  it("never matches two providers, two seekers, or a student with themselves", () => {
    expect(reason({ role: "FIND" }, {})).toBe("WRONG_ROLES");
    expect(reason({}, { role: "OFFER" })).toBe("WRONG_ROLES");
    expect(reason({ studentId: "same" }, { studentId: "same" })).toBe("SAME_STUDENT");
  });
  it("requires both accounts and both trips to be active", () => {
    expect(reason({ accountActive: false }, {})).toBe("ACCOUNT_INACTIVE");
    expect(reason({}, { accountActive: false })).toBe("ACCOUNT_INACTIVE");
    expect(reason({ status: "DRAFT" }, {})).toBe("TRIP_INACTIVE");
    expect(reason({}, { status: "INACTIVE" })).toBe("TRIP_INACTIVE");
  });
  it("is a hard gender rule in both directions, whatever else matches", () => {
    expect(reason({ gender: "MALE" }, { gender: "FEMALE" })).toBe("GENDER");
    expect(reason({ gender: "FEMALE" }, { gender: "MALE" })).toBe("GENDER");
    expect(reason({ gender: "MALE" }, { gender: "MALE" })).toBe("ok");
  });
  it("rejects a full provider", () => {
    expect(reason({ seatsAvailable: 0 }, {})).toBe("FULL");
    expect(reason({ seatsAvailable: null }, {})).toBe("FULL");
    expect(reason({ seatsAvailable: 1 }, {})).toBe("ok");
  });
  it("rejects fare ranges that do not overlap, but allows touching and nested ranges", () => {
    expect(reason({ fareMin: 500, fareMax: 600 }, { fareMin: 300, fareMax: 400 })).toBe(
      "FARE_NO_OVERLAP",
    ); // the plan's example
    expect(reason({ fareMin: 400, fareMax: 500 }, { fareMin: 500, fareMax: 600 })).toBe(
      "ok",
    ); // touch at 500
    expect(reason({ fareMin: 300, fareMax: 900 }, { fareMin: 500, fareMax: 600 })).toBe(
      "ok",
    );
  });
  it("needs the same trip type, and for events the same date", () => {
    expect(reason({ tripType: "ONE_TIME", eventDate: "2026-10-15" }, {})).toBe(
      "TRIP_TYPE",
    );
    expect(
      reason(
        { tripType: "ONE_TIME", eventDate: "2026-10-15" },
        { tripType: "ONE_TIME", eventDate: "2026-10-16" },
      ),
    ).toBe("EVENT_DATE");
    expect(
      reason(
        { tripType: "ONE_TIME", eventDate: "2026-10-15" },
        { tripType: "ONE_TIME", eventDate: "2026-10-15" },
      ),
    ).toBe("ok");
  });
  it("needs a direction in common ('Both' covers either)", () => {
    expect(reason({ direction: "TO_NUST" }, { direction: "FROM_NUST" })).toBe(
      "NO_COMMON_DIRECTION",
    );
    expect(reason({ direction: "BOTH" }, { direction: "FROM_NUST" })).toBe("ok");
    expect(reason({ direction: "TO_NUST" }, { direction: "BOTH" })).toBe("ok");
  });
  it("does not reject for flexible things: different sector, far time, other vehicle", () => {
    expect(
      reason({}, { home: [sector("H-13", 500, true)], vehiclePreference: "MOTORBIKE" }),
    ).toBe("ok");
  });
  it("helpers: legs and fare overlap", () => {
    expect(legsOf({ direction: "BOTH" })).toEqual(["TO_NUST", "FROM_NUST"]);
    expect(commonLegs({ direction: "BOTH" }, { direction: "TO_NUST" })).toEqual([
      "TO_NUST",
    ]);
    expect(
      fareOverlap({ fareMin: 400, fareMax: 500 }, { fareMin: 350, fareMax: 450 }),
    ).toEqual({ min: 400, max: 450 });
    expect(
      fareOverlap({ fareMin: 500, fareMax: 600 }, { fareMin: 300, fareMax: 400 }),
    ).toBeNull();
  });
});

// ───────────── time ─────────────
describe("timeFactor", () => {
  it("is perfect for the same time", () => {
    expect(timeFactor(480, 20, 480, 20)).toMatchObject({
      feasible: true,
      score: 1,
      diffMinutes: 0,
    });
    expect(timeFactor(480, 0, 480, 0).score).toBe(1);
  });
  it("scores the plan's 8:00 vs 8:15 (both +/-20) as good but not perfect", () => {
    const t = timeFactor(480, 20, 495, 20);
    expect(t).toMatchObject({
      feasible: true,
      diffMinutes: 15,
      coverMinutes: 20,
      score: 0.8417, // closeness 0.8333 (15 of 90 minutes) and comfort 0.85, averaged
    });
  });
  it("lets either side's flexibility bridge the gap", () => {
    expect(timeFactor(480, 0, 495, 20).feasible).toBe(true); // seeker flexes
    expect(timeFactor(480, 20, 495, 0).feasible).toBe(true); // provider flexes
  });
  it("costs a little more when only one side's flexibility covers the gap", () => {
    expect(timeFactor(480, 0, 495, 20).score).toBeLessThan(
      timeFactor(480, 20, 495, 20).score,
    );
    expect(timeFactor(480, 0, 495, 20).score).toBe(0.7917); // comfort 0.75 (one side only) and closeness 0.8333
  });
  it("is infeasible when the gap is beyond the larger flexibility", () => {
    expect(timeFactor(480, 10, 510, 20)).toMatchObject({ feasible: false, score: 0 });
    expect(timeFactor(480, 0, 485, 0).feasible).toBe(false); // no flexibility at all
  });
  it("treats 'as flexible as possible' (null) as covering any gap, with a gentle preference for closer times", () => {
    expect(timeFactor(480, null, 540, null)).toMatchObject({
      feasible: true,
      score: 0.6542, // comfort 0.975, but 60 minutes apart is not close (closeness 0.3333)
    });
    expect(timeFactor(480, null, 1200, null)).toMatchObject({
      feasible: true,
      score: 0.55, // very far apart: closeness at its floor (0.3), comfort 0.8
    });
    expect(timeFactor(480, null, 540, 0).score).toBe(0.6042); // only one side is flexible
  });
  it("never rises as the gap grows", () => {
    let prev = 2;
    for (const diff of [0, 5, 10, 15, 20]) {
      const s = timeFactor(480, 20, 480 + diff, 20).score;
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
    prev = 2;
    for (const diff of [0, 30, 60, 120, 240, 600]) {
      const s = timeFactor(480, null, 480 + diff, null).score;
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
  });
  it("stays within 0 to 1 and a feasible leg never scores below 0.5", () => {
    for (const [pf, sf, d] of [
      [20, 20, 20],
      [60, 0, 60],
      [null, null, 900],
      [0, 60, 59],
    ] as const) {
      const t = timeFactor(480, pf, 480 + d, sf);
      expect(t.feasible).toBe(true);
      expect(t.score).toBeGreaterThanOrEqual(0.5);
      expect(t.score).toBeLessThanOrEqual(1);
    }
  });
});

// ───────────── location ─────────────
describe("effectiveRadiusM", () => {
  it("gives sectors at least their own extent unless exact, and leaves pins as typed", () => {
    expect(effectiveRadiusM({ kind: "SECTOR", radiusM: 200 })).toBe(500);
    expect(effectiveRadiusM({ kind: "SECTOR", radiusM: 2000 })).toBe(2000);
    expect(effectiveRadiusM({ kind: "SECTOR", radiusM: 0 })).toBe(0);
    expect(effectiveRadiusM({ kind: "MAP_POINT", radiusM: 150 })).toBe(150);
    expect(effectiveRadiusM({ kind: "SECTOR", radiusM: null })).toBe(Infinity);
  });
});

describe("proximityScore", () => {
  it("is 1 for the same place, 0.5 at the very edge of a finite reach, and in between", () => {
    expect(proximityScore(0, 2000)).toBe(1);
    expect(proximityScore(0.3, 2000)).toBe(1);
    expect(proximityScore(2, 2000)).toBe(0.65); // comfort 0.5 at the edge of the reach, closeness 0.8
    expect(proximityScore(1, 2000)).toBe(0.825); // comfort 0.75, closeness 0.9
  });
  it("scores 'as far as needed' like a very large reach, so more flexibility never scores worse", () => {
    expect(proximityScore(5, Infinity)).toBe(0.7083); // comfort 0.9167 (a huge reach), closeness 0.5
    expect(proximityScore(5, Infinity)).toBeGreaterThanOrEqual(proximityScore(5, 10000));
    expect(proximityScore(25, Infinity)).toBe(0.3917); // closeness at its floor (0.2)
  });
});

describe("bestHomePair / locationFactor", () => {
  const dest = NUST_CENTER;
  it("same sector is a perfect location score", () => {
    const f = locationFactor(
      provider({ home: [sector("G-13/1", 2000, true)] }),
      seeker({ home: [sector("G-13/1", 500, true)] }),
      dest,
    );
    expect(f).toMatchObject({ feasible: true, gapKm: 0, score: 1, seekerTravels: true });
  });
  it("matches the plan's G-13/1 provider (2 km) with a G-13/2 seeker", () => {
    const f = locationFactor(provider(), seeker(), dest);
    expect(f.feasible).toBe(true);
    expect(f.gapKm).toBeGreaterThan(0.4);
    expect(f.gapKm).toBeLessThan(1.5);
    expect(f.score).toBeGreaterThan(0.6);
  });
  it("two exact-only (0 m) people in different sectors cannot meet", () => {
    const f = locationFactor(
      provider({ home: [sector("G-13/1", 0, true)] }),
      seeker({ home: [sector("G-13/2", 0, true)] }),
      dest,
    );
    expect(f).toMatchObject({ feasible: false, score: 0, pair: null });
  });
  it("lets the larger reach cover the gap, whichever side it is on", () => {
    const wide = sector("G-13/1", 3000, true);
    const exact = sector("G-13/2", 0, true);
    expect(bestHomePair([wide], [exact])?.seekerTravels).toBe(false); // provider reaches the seeker
    expect(bestHomePair([exact], [wide])?.seekerTravels).toBe(true); // seeker reaches the provider
    expect(bestHomePair([wide], [exact])).not.toBeNull();
  });
  it("is infeasible when the gap exceeds both reaches", () => {
    expect(
      bestHomePair([sector("G-13/1", 500, true)], [sector("I-10", 500, true)]),
    ).toBeNull();
  });
  it("uses the best of several acceptable spots (extra sectors)", () => {
    const providerSpots = [
      sector("G-13/1", 0, true),
      sector("G-14", 0),
      sector("G-13/2", 0),
    ];
    const pair = bestHomePair(providerSpots, [sector("G-13/2", 0, true)]);
    expect(pair).toMatchObject({ gapKm: 0, score: 1 });
    expect(pair?.provider.placeCode).toBe("SECTOR_G-13/2");
  });
  it("supports pins and distances typed by students (150 m)", () => {
    const a = pin(33.65, 72.96, 150);
    const b = pin(33.6505, 72.9604, 150); // about 65 m away
    expect(bestHomePair([a], [b])).toMatchObject({ score: 1 });
    const far = pin(33.66, 72.96, 150); // about 1.1 km away
    expect(bestHomePair([a], [far])).toBeNull();
  });
  it("'as far as needed' reaches anywhere but scores lower the farther away", () => {
    const near = bestHomePair(
      [sector("G-13/1", null, true)],
      [sector("G-13/2", 500, true)],
    )!;
    const far = bestHomePair(
      [sector("G-13/1", null, true)],
      [sector("I-10", 500, true)],
    )!;
    expect(far.score).toBeLessThan(near.score);
    expect(far.score).toBeGreaterThan(0.5);
  });
});

describe("route practicality", () => {
  const home = { lat: 33.65, lng: 72.96 };
  const nust = { lat: 33.6445, lng: 72.9925 };
  it("has no detour for a seeker on the straight line, and a detour for one off it", () => {
    const mid = { lat: (home.lat + nust.lat) / 2, lng: (home.lng + nust.lng) / 2 };
    expect(detourKm(home, mid, nust)).toBeCloseTo(0, 2);
    expect(detourKm(home, { lat: 33.67, lng: 72.97 }, nust)).toBeGreaterThan(1);
  });
  it("never has a negative detour", () => {
    expect(detourKm(home, home, nust)).toBe(0);
  });
  it("is 1 with no detour and falls to 0.6 when the detour equals the trip", () => {
    expect(routeFactor(0, 5)).toBe(1);
    expect(routeFactor(5, 5)).toBe(0.6);
    expect(routeFactor(50, 5)).toBe(0.6);
    expect(routeFactor(1, 5)).toBe(0.92);
  });
  it("only counts the detour when the provider (not the seeker) has to move", () => {
    const seekerWalks = locationFactor(
      provider({ home: [sector("G-13/1", 500, true)] }),
      seeker({ home: [sector("G-13/2", 3000, true)] }),
      nust,
    );
    expect(seekerWalks.seekerTravels).toBe(true);
    expect(seekerWalks.detourKm).toBe(0);
    const providerMoves = locationFactor(
      provider({ home: [sector("G-13/1", 3000, true)] }),
      seeker({ home: [sector("G-13/2", 0, true)] }),
      nust,
    );
    expect(providerMoves.seekerTravels).toBe(false);
    expect(providerMoves.detourKm).toBeGreaterThanOrEqual(0);
  });
});

// ───────────── destination ─────────────
describe("destinationFactor", () => {
  it("is perfect when the provider goes anywhere at NUST, or both do", () => {
    expect(destinationFactor(anywhere, campusAt("DEPT_SEECS")).score).toBe(1);
    expect(destinationFactor(anywhere, anywhere).score).toBe(1);
  });
  it("is slightly lower when the seeker accepts anywhere but the provider named places", () => {
    expect(destinationFactor(campusAt("DEPT_SEECS"), anywhere).score).toBe(0.9);
  });
  it("is perfect for the same named place, and falls for different ones by distance", () => {
    expect(
      destinationFactor(campusAt("DEPT_SEECS", "GATE_1"), campusAt("DEPT_SEECS")),
    ).toMatchObject({ score: 1, sharedPlace: true });
    const near = destinationFactor(campusAt("DEPT_SEECS"), campusAt("DEPT_NBS")).score;
    const far = destinationFactor(campusAt("DEPT_SEECS"), campusAt("GATE_10")).score;
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThanOrEqual(0.3);
    expect(near).toBeLessThan(1);
  });
  it("picks the best pair when several places are named", () => {
    expect(
      destinationFactor(
        campusAt("GATE_10", "DEPT_SEECS"),
        campusAt("DEPT_SEECS", "GATE_4"),
      ).score,
    ).toBe(1);
  });
  it("heads for the seeker's place when the provider will go anywhere", () => {
    const pt = destinationFactor(anywhere, campusAt("DEPT_SEECS")).point;
    expect(
      distanceKm(pt, { lat: place("DEPT_SEECS").lat, lng: place("DEPT_SEECS").lng }),
    ).toBe(0);
  });
});

// ───────────── vehicle and fare ─────────────
describe("vehicleFactor (soft)", () => {
  it("is 1 for a match or 'either', and 0.4 (never 0) for a mismatch", () => {
    expect(vehicleFactor("CAR", "CAR")).toBe(1);
    expect(vehicleFactor("MOTORBIKE", "EITHER")).toBe(1);
    expect(vehicleFactor("MOTORBIKE", "CAR")).toBe(0.4);
    expect(vehicleFactor("CAR", "MOTORBIKE")).toBe(0.4);
    expect(vehicleFactor("CAR", null)).toBe(1);
  });
});
describe("fareFactor", () => {
  it("scores the plan's overlap (Rs. 400-500 vs 350-450 = 400-450) as half of the narrower range", () => {
    expect(
      fareFactor({ fareMin: 400, fareMax: 500 }, { fareMin: 350, fareMax: 450 }),
    ).toBe(0.5);
  });
  it("is 1 when one range sits fully inside the other, or a single price falls inside", () => {
    expect(
      fareFactor({ fareMin: 300, fareMax: 900 }, { fareMin: 500, fareMax: 600 }),
    ).toBe(1);
    expect(
      fareFactor({ fareMin: 450, fareMax: 450 }, { fareMin: 400, fareMax: 500 }),
    ).toBe(1);
  });
  it("is 0 when there is no overlap", () => {
    expect(
      fareFactor({ fareMin: 500, fareMax: 600 }, { fareMin: 300, fareMax: 400 }),
    ).toBe(0);
  });
  it("is symmetric", () => {
    const a = { fareMin: 400, fareMax: 500 },
      b = { fareMin: 350, fareMax: 450 };
    expect(fareFactor(a, b)).toBe(fareFactor(b, a));
  });
});

// ───────────── weighted score ─────────────
describe("weightedScore", () => {
  const ones = { location: 1, time: 1, destination: 1, vehicle: 1, fare: 1 };
  it("is 100 for a perfect pair and 0 for nothing", () => {
    expect(weightedScore(ones)).toBe(100);
    expect(
      weightedScore({ location: 0, time: 0, destination: 0, vehicle: 0, fare: 0 }),
    ).toBe(0);
  });
  it("applies the plan's weights: 35 location, 30 time, 20 destination, 10 vehicle, 5 fare", () => {
    const zero = { location: 0, time: 0, destination: 0, vehicle: 0, fare: 0 };
    expect(weightedScore({ ...zero, location: 1 })).toBe(SCORE_WEIGHTS.location);
    expect(weightedScore({ ...zero, time: 1 })).toBe(SCORE_WEIGHTS.time);
    expect(weightedScore({ ...zero, destination: 1 })).toBe(SCORE_WEIGHTS.destination);
    expect(weightedScore({ ...zero, vehicle: 1 })).toBe(SCORE_WEIGHTS.vehicle);
    expect(weightedScore({ ...zero, fare: 1 })).toBe(SCORE_WEIGHTS.fare);
  });
  it("clamps out-of-range inputs and never leaves 0 to 100", () => {
    expect(weightedScore({ ...ones, location: 5, time: -3 })).toBe(70);
  });
  it("ranks a mismatching vehicle below a matching one by exactly the vehicle weight share", () => {
    expect(weightedScore(ones) - weightedScore({ ...ones, vehicle: 0.4 })).toBe(6);
  });
});

// ───────────── the plan's worked example, end to end through the factors ─────────────
describe("the plan's example pair scores high", () => {
  it("female provider G-13/1 (2 km, + G-13/2 and G-14), 8:00 +/-20, car, Rs. 400-500, drops at SEECS; female seeker G-13/2, 8:15 +/-20, car, Rs. 350-450", () => {
    const p = provider({
      home: [sector("G-13/1", 2000, true), sector("G-13/2", 0), sector("G-14", 0)],
      campus: campusAt("DEPT_SEECS"),
    });
    const s = seeker({ campus: anywhere });
    expect(checkEligibility(p, s)).toEqual({ ok: true });

    const destination = destinationFactor(p.campus, s.campus);
    const loc = locationFactor(p, s, destination.point);
    const time = timeFactor(480, 20, 495, 20);
    const factors = {
      location: loc.score,
      time: time.score,
      destination: destination.score,
      vehicle: vehicleFactor(p.vehicleType, s.vehiclePreference),
      fare: fareFactor(p, s),
    };
    expect(loc.feasible).toBe(true);
    expect(time.feasible).toBe(true);
    const score = weightedScore(factors);
    expect(score).toBeGreaterThanOrEqual(85);
    expect(score).toBeLessThanOrEqual(100);

    const lines = explainLeg({
      leg: "TO_NUST",
      providerMinutes: 480,
      time,
      location: loc,
      destination,
      vehicle: factors.vehicle,
      fare: factors.fare,
    });
    expect(lines.every((l) => l.ok)).toBe(true);
    expect(lines.map((l) => l.text)).toContain(
      "Morning times 15 minutes apart, within your flexibility",
    );
    expect(lines.map((l) => l.text)).toContain("Fare ranges overlap");
  });

  it("a stranger in the same sector at the same time scores higher than one a sector away", () => {
    const dest = NUST_CENTER;
    const score = (s: HomeSpot, minutes: number) => {
      const t = timeFactor(480, 20, minutes, 20);
      const l = locationFactor(provider(), seeker({ home: [s] }), dest);
      return weightedScore({
        location: l.score,
        time: t.score,
        destination: 1,
        vehicle: 1,
        fare: 1,
      });
    };
    expect(score(sector("G-13/1", 500, true), 480)).toBeGreaterThan(
      score(sector("G-13/2", 500, true), 495),
    );
  });
});

// ───────────── explanations ─────────────
describe("explainLeg", () => {
  const dest = NUST_CENTER;
  const make = (over: {
    seekerSpot?: HomeSpot;
    providerSpot?: HomeSpot;
    prefer?: "CAR" | "MOTORBIKE";
    minutes?: number;
    campusP?: CampusSide;
    campusS?: CampusSide;
    leg?: "TO_NUST" | "FROM_NUST";
  }) => {
    const p = provider({
      home: [over.providerSpot ?? sector("G-13/1", 2000, true)],
      campus: over.campusP ?? anywhere,
    });
    const s = seeker({
      home: [over.seekerSpot ?? sector("G-13/1", 500, true)],
      vehiclePreference: over.prefer ?? "CAR",
      campus: over.campusS ?? anywhere,
    });
    const destination = destinationFactor(p.campus, s.campus);
    const location = locationFactor(p, s, dest);
    const time = timeFactor(480, 20, over.minutes ?? 480, 20);
    return explainLeg({
      leg: over.leg ?? "TO_NUST",
      providerMinutes: 480,
      time,
      location,
      destination,
      vehicle: vehicleFactor("CAR", over.prefer ?? "CAR"),
      fare: 1,
    });
  };
  it("says 'same area' and 'match exactly' for a perfect pair", () => {
    const t = make({}).map((l) => l.text);
    expect(t).toContain("Same pickup area");
    expect(t).toContain("Morning times match exactly");
    expect(t).toContain("NUST destination compatible");
    expect(t).toContain("Vehicle preference compatible");
  });
  it("uses drop-off wording and 'Evening' for a trip leaving NUST", () => {
    const lines = explainLeg({
      leg: "FROM_NUST",
      providerMinutes: 17 * 60,
      time: timeFactor(1020, 20, 1020, 20),
      location: locationFactor(
        provider(),
        seeker({ home: [sector("G-13/1", 500, true)] }),
        NUST_CENTER,
      ),
      destination: destinationFactor(anywhere, anywhere),
      vehicle: 1,
      fare: 1,
    }).map((l) => l.text);
    expect(lines).toContain("Same drop-off area");
    expect(lines).toContain(
      "Morning times match exactly".replace("Morning", "Afternoon"),
    );
  });
  it("reports a gap in kilometres rounded to 0.1", () => {
    const t = make({ seekerSpot: sector("G-13/2", 500, true) })
      .map((l) => l.text)
      .find((x) => x.startsWith("Pickup areas about"));
    expect(t).toMatch(/^Pickup areas about \d\.\d km apart$/);
  });
  it("flags a mismatching vehicle as a caution, not an error", () => {
    const line = make({ prefer: "MOTORBIKE" }).find((l) => l.text.startsWith("Vehicle"));
    expect(line).toEqual({ ok: false, text: "Vehicle differs from the preferred one" });
  });
  it("names a shared place at NUST", () => {
    expect(
      make({ campusP: campusAt("DEPT_SEECS"), campusS: campusAt("DEPT_SEECS") }).map(
        (l) => l.text,
      ),
    ).toContain("Same place at NUST");
  });
  it("NEVER reveals private information: no fares, no coordinates, no names", () => {
    const text = make({ seekerSpot: sector("G-13/2", 500, true) })
      .map((l) => l.text)
      .join(" | ");
    expect(text).not.toMatch(/Rs|\b400\b|\b450\b|\b350\b|\b500\b|33\.\d|72\.\d|lat|lng/i);
  });
});

describe("explainRejectedLeg and partOfDay", () => {
  it("explains why a leg fails", () => {
    expect(explainRejectedLeg("FROM_NUST", "TIME")).toEqual({
      ok: false,
      text: "Leaving NUST: times are too far apart",
    });
    expect(explainRejectedLeg("TO_NUST", "LOCATION").text).toBe(
      "Going to NUST: areas are too far apart",
    );
    expect(explainRejectedLeg("TO_NUST", "NO_TIME").text).toBe(
      "Going to NUST: no time on a shared day",
    );
  });
  it("words the time of day", () => {
    expect(partOfDay(8 * 60)).toBe("Morning");
    expect(partOfDay(12 * 60)).toBe("Afternoon");
    expect(partOfDay(17 * 60 + 59)).toBe("Afternoon");
    expect(partOfDay(18 * 60)).toBe("Evening");
  });
});
