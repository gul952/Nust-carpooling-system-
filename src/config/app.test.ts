import { describe, expect, it } from "vitest";
import { SCORE_WEIGHTS } from "./app";
import { totalWeight } from "@/lib/score-weights";

describe("SCORE_WEIGHTS", () => {
  it("sums to exactly 100", () => {
    expect(totalWeight(SCORE_WEIGHTS)).toBe(100);
  });

  it("matches the plan's starting weights", () => {
    expect(SCORE_WEIGHTS).toEqual({
      location: 35,
      time: 30,
      destination: 20,
      vehicle: 10,
      fare: 5,
    });
  });
});
