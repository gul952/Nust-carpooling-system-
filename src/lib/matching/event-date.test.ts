import { describe, expect, it } from "vitest";
import { eventHasPassed, todayInPakistan } from "./adapter";

const day = (d: string) => new Date(`${d}T00:00:00Z`);

describe("Pakistan's date", () => {
  it("is UTC plus five hours", () => {
    expect(todayInPakistan(new Date("2026-10-15T18:59:59Z"))).toBe("2026-10-15");
    expect(todayInPakistan(new Date("2026-10-15T19:00:00Z"))).toBe("2026-10-16"); // midnight in Pakistan
    expect(todayInPakistan(new Date("2026-10-15T00:00:00Z"))).toBe("2026-10-15");
  });
});

describe("a one-time trip's day", () => {
  it("is still live on the event day, all day, Pakistan time", () => {
    const eventDay = day("2026-10-15");
    expect(eventHasPassed(eventDay, new Date("2026-10-14T10:00:00Z"))).toBe(false); // the day before
    expect(eventHasPassed(eventDay, new Date("2026-10-14T19:00:00Z"))).toBe(false); // 00:00 on the day
    expect(eventHasPassed(eventDay, new Date("2026-10-15T18:59:00Z"))).toBe(false); // 23:59 on the day
  });

  it("is over from midnight after the event", () => {
    const eventDay = day("2026-10-15");
    expect(eventHasPassed(eventDay, new Date("2026-10-15T19:00:00Z"))).toBe(true);
    expect(eventHasPassed(eventDay, new Date("2026-12-01T00:00:00Z"))).toBe(true);
  });

  it("never ends a trip without an event date", () => {
    expect(eventHasPassed(null, new Date("2030-01-01T00:00:00Z"))).toBe(false);
  });
});
