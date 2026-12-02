import { describe, expect, it } from "vitest";
import { DAYS } from "@/config/app";
import type { Day } from "@/lib/trips/schedule";
import { PLACES } from "../../../prisma/seed-data";
import { providerTrip, seekerTrip, sector } from "./fixtures";
import { matchAgainst, matchTrips } from "./pair";
import { weightedScore } from "./score";
import type { MatchTrip, Slot } from "./types";

/** Seeded random generator, so any failure reproduces. */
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
const R = rng(8_2026_10_11);
const int = (lo: number, hi: number) => lo + Math.floor(R() * (hi - lo + 1));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(R() * xs.length)];
const shuffle = <T>(xs: T[]): T[] =>
  xs
    .map((x) => [R(), x] as const)
    .sort((a, b) => a[0] - b[0])
    .map((p) => p[1]);

const FLEX = [0, 10, 20, 30, 40, 60, null] as const;
const RADII = [0, 500, 1000, 2000, 5000, null] as const;
const SECTORS = PLACES.filter((p) => p.kind === "SECTOR" && !p.code.includes("/")).map(
  (p) => p.name,
);

function randomSlots(direction: MatchTrip["direction"]): Slot[] {
  const days = shuffle([...DAYS]).slice(0, int(1, 5));
  return days.map((day) => {
    const going = direction !== "FROM_NUST" ? int(6 * 60, 10 * 60) : null;
    const leaving = direction !== "TO_NUST" ? int(14 * 60, 19 * 60) : null;
    return {
      day,
      goingMinutes: going,
      leavingMinutes: leaving,
      goingFlexMinutes: going === null ? null : pick(FLEX),
      leavingFlexMinutes: leaving === null ? null : pick(FLEX),
    };
  });
}

function pair(over: { gender?: "MALE" | "FEMALE" } = {}) {
  const pd = pick(["TO_NUST", "FROM_NUST", "BOTH"] as const);
  const sd = pick(["TO_NUST", "FROM_NUST", "BOTH"] as const);
  const gender = over.gender ?? pick(["MALE", "FEMALE"] as const);
  const provider = providerTrip({
    direction: pd,
    gender,
    slots: randomSlots(pd),
    seatsAvailable: int(1, 3),
    home: [{ ...sector(pick(SECTORS), pick(RADII), true) }],
    vehicleType: pick(["CAR", "MOTORBIKE"] as const),
  });
  const seeker = seekerTrip({
    direction: sd,
    gender,
    slots: randomSlots(sd),
    vehiclePreference: pick(["CAR", "MOTORBIKE", "EITHER"] as const),
    home: [{ ...sector(pick(SECTORS), pick(RADII), true) }],
    fareMin: 350,
    fareMax: 450,
  });
  return { provider, seeker };
}

const N = 2500;
const dayIdx = (d: Day) => DAYS.indexOf(d);

describe("pair matching properties", () => {
  it("scores are whole numbers from 0 to 100 and each leg's strength agrees with whether anything works", () => {
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair();
      const m = matchTrips(provider, seeker);
      if (!m.match) continue;
      expect(Number.isInteger(m.score)).toBe(true);
      expect(m.score).toBeGreaterThanOrEqual(0);
      expect(m.score).toBeLessThanOrEqual(100);
      for (const leg of m.legs) {
        expect(leg.score).toBeGreaterThanOrEqual(0);
        expect(leg.score).toBeLessThanOrEqual(100);
        expect(leg.strength === "NONE").toBe(leg.compatible.length === 0);
        expect(leg.coverage).toBeGreaterThanOrEqual(0);
        expect(leg.coverage).toBeLessThanOrEqual(1);
      }
      expect(m.legs.some((l) => l.compatible.length > 0)).toBe(true);
    }
  });

  it("compatible days are real: shared by both, in week order, and every compatible slot is feasible", () => {
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair();
      const m = matchTrips(provider, seeker);
      if (!m.match) continue;
      const pDays = new Set(provider.slots.map((s) => s.day));
      const sDays = new Set(seeker.slots.map((s) => s.day));
      for (const d of m.compatibleDays) {
        expect(pDays.has(d) && sDays.has(d)).toBe(true);
      }
      expect([...m.compatibleDays].sort((a, b) => dayIdx(a) - dayIdx(b))).toEqual(
        m.compatibleDays,
      );
      for (const leg of m.legs) {
        for (const c of leg.compatible) expect(c.time.feasible).toBe(true);
        for (const c of leg.tooFar) expect(c.time.feasible).toBe(false);
        // Everything the seeker wants is accounted for exactly once.
        expect(leg.compatible.length + leg.tooFar.length + leg.missingDays.length).toBe(
          leg.wanted,
        );
      }
    }
  });

  it("never matches different genders, whatever else lines up", () => {
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair();
      const flipped = {
        ...seeker,
        gender: provider.gender === "MALE" ? ("FEMALE" as const) : ("MALE" as const),
      };
      const m = matchTrips(provider, flipped);
      expect(m).toEqual({ match: false, reason: "GENDER" });
    }
  });

  it("more time flexibility never removes a match or a compatible day", () => {
    let checked = 0;
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair({ gender: "FEMALE" });
      const before = matchTrips(provider, seeker);
      if (!before.match) continue;
      checked++;
      const widen = (t: MatchTrip): MatchTrip => ({
        ...t,
        slots: t.slots.map((s) => ({
          ...s,
          goingFlexMinutes:
            s.goingMinutes === null ? null : R() < 0.5 ? null : s.goingFlexMinutes,
          leavingFlexMinutes:
            s.leavingMinutes === null ? null : R() < 0.5 ? null : s.leavingFlexMinutes,
        })),
      });
      const after = matchTrips(widen(provider), widen(seeker));
      expect(after.match).toBe(true);
      if (after.match)
        for (const d of before.compatibleDays) expect(after.compatibleDays).toContain(d);
    }
    expect(checked).toBeGreaterThan(200);
  });

  it("a larger home reach never removes a match", () => {
    let checked = 0;
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair({ gender: "FEMALE" });
      if (!matchTrips(provider, seeker).match) continue;
      checked++;
      const wider: MatchTrip = {
        ...provider,
        home: provider.home.map((h) => ({ ...h, radiusM: null })),
      };
      expect(matchTrips(wider, seeker).match).toBe(true);
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("offering an extra day never loses a match or a compatible day", () => {
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair({ gender: "FEMALE" });
      const before = matchTrips(provider, seeker);
      if (!before.match) continue;
      const free = DAYS.filter((d) => !provider.slots.some((s) => s.day === d));
      if (free.length === 0) continue;
      const extra: Slot = { ...provider.slots[0], day: pick(free) };
      const after = matchTrips(
        { ...provider, slots: [...provider.slots, extra] },
        seeker,
      );
      expect(after.match).toBe(true);
      if (after.match)
        for (const d of before.compatibleDays) expect(after.compatibleDays).toContain(d);
    }
  });

  it("the order slots were saved in never changes the result", () => {
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair({ gender: "FEMALE" });
      const a = matchTrips(provider, seeker);
      const b = matchTrips(
        { ...provider, slots: shuffle(provider.slots) },
        { ...seeker, slots: shuffle(seeker.slots) },
      );
      expect(b).toEqual(a);
    }
  });

  it("coverage only ever lowers a score, by at most 40 percent, and full coverage lowers nothing", () => {
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair({ gender: "FEMALE" });
      const m = matchTrips(provider, seeker);
      if (!m.match) continue;
      expect(m.coverage).toBeGreaterThan(0);
      expect(m.coverage).toBeLessThanOrEqual(1);
      const unscaled = weightedScore(m.factors);
      expect(m.score).toBeLessThanOrEqual(unscaled);
      expect(m.score).toBeGreaterThanOrEqual(Math.floor(unscaled * 0.6));
      if (m.coverage === 1) expect(m.score).toBe(unscaled);
    }
  });

  it("never changes its inputs", () => {
    for (let i = 0; i < 300; i++) {
      const { provider, seeker } = pair({ gender: "FEMALE" });
      const snapshot = JSON.stringify([provider, seeker]);
      matchTrips(provider, seeker);
      expect(JSON.stringify([provider, seeker])).toBe(snapshot);
    }
  });

  it("every explanation line is one of the approved sentence shapes (so nothing private can slip in)", () => {
    const allowedLines = [
      /^Same (pickup|drop-off) area$/,
      /^(Pickup|Drop-off) areas about \d+\.\d km apart$/,
      /^Needs a detour of about \d+\.\d km$/,
      /^(Morning|Afternoon|Evening) times (match exactly|\d+ minutes? apart, within your flexibility)$/,
      /^(Going to NUST|Leaving NUST): (times are too far apart|areas are too far apart|no time on a shared day)$/,
      /^Compatible days: (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)( & |, | )?.*$/,
      /^Works for \d+ of \d+ requested trips$/,
      /^Covers (going to|leaving) NUST only$/,
      /^Same place at NUST$/,
      /^NUST destination compatible$/,
      /^NUST places are near each other$/,
      /^Vehicle preference compatible$/,
      /^Vehicle differs from the preferred one$/,
      /^Fare ranges overlap$/,
    ];
    const allowedSummary =
      /^(Going to NUST|Leaving NUST): (.+ \((strong|good|fair|weak) match\)|not compatible)$/;
    for (let i = 0; i < N; i++) {
      const { provider, seeker } = pair({ gender: "FEMALE" });
      const m = matchTrips(provider, seeker);
      if (!m.match) continue;
      for (const line of m.explanation) {
        expect(
          allowedLines.some((re) => re.test(line.text)),
          line.text,
        ).toBe(true);
      }
      for (const line of m.summary) expect(allowedSummary.test(line), line).toBe(true);
    }
  });

  it("ranking is best-first, and gives the same order every time", () => {
    for (let i = 0; i < 200; i++) {
      const { provider } = pair({ gender: "FEMALE" });
      const others = Array.from({ length: 8 }, (_, k) => ({
        ...pair({ gender: "FEMALE" }).seeker,
        id: `s${k}`,
        studentId: `s${k}`,
      }));
      const ranked = matchAgainst(provider, others);
      for (let k = 1; k < ranked.length; k++)
        expect(ranked[k - 1].result.score).toBeGreaterThanOrEqual(ranked[k].result.score);
      expect(matchAgainst(provider, [...others].reverse()).map((c) => c.trip.id)).toEqual(
        ranked.map((c) => c.trip.id),
      );
    }
  });

  it("the same event adds exactly the bonus (capped at 100), and never turns a non-match into a match", () => {
    for (let i = 0; i < 400; i++) {
      const dir = pick(["TO_NUST", "FROM_NUST"] as const);
      const t = int(6 * 60, 20 * 60);
      const mkSlot = (flex: number | null): Slot =>
        dir === "TO_NUST"
          ? {
              day: null,
              goingMinutes: t,
              leavingMinutes: null,
              goingFlexMinutes: flex,
              leavingFlexMinutes: null,
            }
          : {
              day: null,
              goingMinutes: null,
              leavingMinutes: t,
              goingFlexMinutes: null,
              leavingFlexMinutes: flex,
            };
      const common = {
        tripType: "ONE_TIME" as const,
        direction: dir,
        eventDate: "2026-10-15",
        gender: "FEMALE" as const,
      };
      const p = providerTrip({
        ...common,
        eventName: "NUST Concert",
        slots: [mkSlot(20)],
      });
      const same = matchTrips(
        p,
        seekerTrip({ ...common, eventName: "nust concert", slots: [mkSlot(20)] }),
      );
      const other = matchTrips(
        p,
        seekerTrip({ ...common, eventName: "Robotics Workshop", slots: [mkSlot(20)] }),
      );
      expect(same.match).toBe(other.match);
      if (same.match && other.match)
        expect(same.score).toBe(Math.min(100, other.score + 5));
    }
  });
});
