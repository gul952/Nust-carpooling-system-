import { describe, expect, it } from "vitest";
import { SCORE_WEIGHTS } from "@/config/app";
import { at, providerTrip, sector, seekerTrip, slot } from "./fixtures";
import { matchTrips } from "./pair";
import {
  DEFAULT_RANKING,
  FACTOR_KEYS,
  blendWeights,
  isValidRanking,
  weightsFromRanking,
} from "./priorities";
import { weightedScore } from "./score";

const total = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

describe("priorities to weights", () => {
  it("the default order gives exactly the original weights", () => {
    expect(weightsFromRanking(DEFAULT_RANKING)).toEqual(SCORE_WEIGHTS);
    expect(weightsFromRanking([])).toEqual(SCORE_WEIGHTS);
    expect(weightsFromRanking(undefined)).toEqual(SCORE_WEIGHTS);
  });
  it("every ranking gives weights that add up to 100, biggest first", () => {
    const orders = [
      ["time", "fare", "vehicle", "destination", "location"],
      ["fare", "location", "time", "destination", "vehicle"],
      ["vehicle", "destination", "fare", "time", "location"],
    ] as const;
    for (const o of orders) {
      const w = weightsFromRanking(o);
      expect(total(w)).toBe(100);
      expect(o.map((k) => w[k])).toEqual([35, 30, 20, 10, 5]);
    }
  });
  it("an invalid ranking (repeats, missing or unknown factors) falls back to the defaults", () => {
    expect(isValidRanking(["time", "time", "fare", "vehicle", "location"])).toBe(false);
    expect(isValidRanking(["time", "fare"])).toBe(false);
    expect(isValidRanking(["time", "fare", "vehicle", "destination", "colour"])).toBe(
      false,
    );
    expect(isValidRanking("location")).toBe(false);
    expect(weightsFromRanking(["time", "time", "fare", "vehicle", "location"])).toEqual(
      SCORE_WEIGHTS,
    );
    expect(FACTOR_KEYS).toHaveLength(5);
  });
  it("a pair uses the average of both students, and is symmetric", () => {
    const a = weightsFromRanking(["time", "location", "destination", "vehicle", "fare"]);
    const b = weightsFromRanking(["fare", "vehicle", "destination", "time", "location"]);
    expect(blendWeights(a, b)).toEqual(blendWeights(b, a));
    expect(total(blendWeights(a, b))).toBe(100);
    expect(blendWeights(undefined, undefined)).toEqual(SCORE_WEIGHTS);
    expect(blendWeights(a, undefined)).toEqual(blendWeights(undefined, a));
  });
});

describe("priorities change the score in the direction they say", () => {
  // Same area, but the times are 18 minutes apart: time is the weaker factor.
  const base = () => ({
    provider: providerTrip({ slots: [slot("MON", at(8), at(16))] }),
    seeker: seekerTrip({ slots: [slot("MON", at(8, 18), at(16, 18))] }),
  });
  const score = (
    p: ReturnType<typeof base>["provider"],
    s: ReturnType<typeof base>["seeker"],
  ) => {
    const r = matchTrips(p, s);
    if (!r.match) throw new Error(r.reason);
    return r.score;
  };

  it("a pair with slightly off times scores lower for someone who ranks timing first than for someone who ranks it last", () => {
    const { provider, seeker } = base();
    const neutral = score(provider, seeker);
    const timeFirst = weightsFromRanking([
      "time",
      "location",
      "destination",
      "vehicle",
      "fare",
    ]);
    const locationFirst = weightsFromRanking([
      "location",
      "destination",
      "vehicle",
      "fare",
      "time",
    ]);
    const withTime = score(
      { ...provider, weights: timeFirst },
      { ...seeker, weights: timeFirst },
    );
    const withLocation = score(
      { ...provider, weights: locationFirst },
      { ...seeker, weights: locationFirst },
    );
    expect(withTime).toBeLessThanOrEqual(neutral);
    expect(withLocation).toBeGreaterThanOrEqual(neutral);
    expect(withTime).toBeLessThan(withLocation);
  });

  it("is the same percentage whoever's trip is the subject (only one student ranked)", () => {
    const { provider, seeker } = base();
    const w = weightsFromRanking(["time", "location", "destination", "vehicle", "fare"]);
    const one = score({ ...provider, weights: w }, seeker);
    expect(one).toBe(score(provider, { ...seeker, weights: w }));
  });

  it("never changes who is eligible: hard rules ignore priorities", () => {
    const { provider, seeker } = base();
    const w = weightsFromRanking(["fare", "vehicle", "destination", "time", "location"]);
    const male = { ...seeker, gender: "MALE" as const, weights: w };
    expect(matchTrips({ ...provider, weights: w }, male)).toMatchObject({
      match: false,
      reason: "GENDER",
    });
  });

  it("weightedScore takes the weights it is given", () => {
    const f = { location: 1, time: 0, destination: 0, vehicle: 0, fare: 0 };
    expect(weightedScore(f)).toBe(35);
    expect(
      weightedScore(
        f,
        weightsFromRanking(["fare", "vehicle", "destination", "time", "location"]),
      ),
    ).toBe(5);
    void sector;
  });
});
