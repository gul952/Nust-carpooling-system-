import { describe, expect, it } from "vitest";
import { stepLocks } from "./steps";

const open = (locks: ReturnType<typeof stepLocks>) => locks.map((l) => l.open);

describe("journey step locks", () => {
  it("locks nothing while progress is unknown", () => {
    expect(open(stepLocks(null))).toEqual([true, true, true, true, true, true]);
  });

  it("a brand-new student can reach only Welcome, Account and Dashboard", () => {
    const locks = stepLocks({ hasMode: false, finishedTrips: 0 });
    expect(open(locks)).toEqual([true, true, true, false, false, false]);
    expect(locks[3]).toEqual({
      open: false,
      reason: "Finish setting up on your dashboard first",
    });
  });

  it("choosing a mode opens My trips; Matches and Requests wait for a finished trip", () => {
    const locks = stepLocks({ hasMode: true, finishedTrips: 0 });
    expect(open(locks)).toEqual([true, true, true, true, false, false]);
    expect(locks[4]).toEqual({ open: false, reason: "Add a trip first" });
  });

  it("one finished trip opens everything", () => {
    expect(open(stepLocks({ hasMode: true, finishedTrips: 1 }))).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
  });
});
