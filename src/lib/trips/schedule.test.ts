import { describe, expect, it } from "vitest";
import {
  describeSchedule,
  eventDateProblem,
  flexFromDb,
  flexLabel,
  flexToDb,
  formatMinutes,
  makeTripInputSchema,
  parseTime,
  todayInPakistan,
  toTimeInput,
} from "./schedule";

// 10 Oct 2026, 20:00 UTC = 11 Oct 01:00 in Pakistan (UTC+5): tests the day rollover.
const NOW = new Date("2026-10-10T20:00:00Z");
const schema = makeTripInputSchema(() => NOW);

const regular = (over: Record<string, unknown> = {}) => ({
  role: "OFFER",
  tripType: "REGULAR",
  direction: "BOTH",
  schedule: [
    { day: "MON", going: "08:00", leaving: "16:00" },
    { day: "TUE", going: "08:30", leaving: "17:00" },
  ],
  ...over,
});
const event = (over: Record<string, unknown> = {}, ev: Record<string, unknown> = {}) => ({
  role: "FIND",
  tripType: "ONE_TIME",
  direction: "FROM_NUST",
  event: {
    name: "NUST Concert",
    date: "2026-10-15",
    leaving: "20:00",
    leavingFlex: 20,
    ...ev,
  },
  ...over,
});
const messages = (input: unknown) => {
  const r = schema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("time helpers", () => {
  it("parses and formats times", () => {
    expect(parseTime("08:30")).toBe(510);
    expect(parseTime("00:00")).toBe(0);
    expect(parseTime("23:59")).toBe(1439);
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("8:30")).toBeNull();
    expect(parseTime("08:60")).toBeNull();
    expect(toTimeInput(510)).toBe("08:30");
    expect(formatMinutes(0)).toBe("12:00 AM");
    expect(formatMinutes(720)).toBe("12:00 PM");
    expect(formatMinutes(960)).toBe("4:00 PM");
    expect(formatMinutes(510)).toBe("8:30 AM");
  });
  it("round-trips flexibility, storing 'as much as possible' as NULL", () => {
    expect(flexToDb("ANY")).toBeNull();
    expect(flexToDb(20)).toBe(20);
    expect(flexToDb(0)).toBe(0);
    expect(flexFromDb(null)).toBe("ANY");
    expect(flexFromDb(30)).toBe(30);
    expect(flexLabel(0)).toBe("Exact time");
    expect(flexLabel(20)).toBe("± 20 min");
    expect(flexLabel("ANY")).toMatch(/as possible/i);
  });
});

describe("event dates (Pakistan time)", () => {
  it("uses the Pakistan calendar day", () => {
    expect(todayInPakistan(NOW)).toBe("2026-10-11");
  });
  it("rejects past, impossible and far-future dates but allows today", () => {
    expect(eventDateProblem("2026-10-10", NOW)).toMatch(/past/);
    expect(eventDateProblem("2026-10-11", NOW)).toBeNull();
    expect(eventDateProblem("2026-02-30", NOW)).toMatch(/valid/);
    expect(eventDateProblem("not-a-date", NOW)).toMatch(/valid/);
    expect(eventDateProblem("2028-01-01", NOW)).toMatch(/year/);
  });
});

describe("regular trips", () => {
  it("normalises the plan's example week, sorted Monday first", () => {
    const r = schema.parse(
      regular({
        schedule: [
          { day: "TUE", going: "08:30", leaving: "17:00", goingFlex: "ANY" },
          { day: "MON", going: "08:00", leaving: "16:00", goingFlex: 20 },
        ],
      }),
    );
    expect(r.slots.map((s) => s.day)).toEqual(["MON", "TUE"]);
    expect(r.slots[0]).toEqual({
      day: "MON",
      goingMinutes: 480,
      leavingMinutes: 960,
      goingFlexMinutes: 20,
      leavingFlexMinutes: 20,
    });
    expect(r.slots[1].goingFlexMinutes).toBeNull(); // as much as possible
    expect(r.eventName).toBeNull();
  });
  it("lets each day have different times and flexibility", () => {
    const r = schema.parse(
      regular({
        schedule: [
          {
            day: "MON",
            going: "08:00",
            leaving: "16:00",
            goingFlex: 10,
            leavingFlex: 60,
          },
          {
            day: "FRI",
            going: "09:00",
            leaving: "13:30",
            goingFlex: 0,
            leavingFlex: "ANY",
          },
        ],
      }),
    );
    expect(r.slots[1]).toMatchObject({
      day: "FRI",
      goingFlexMinutes: 0,
      leavingFlexMinutes: null,
    });
  });
  it("needs at least one day, and no duplicate days", () => {
    expect(messages(regular({ schedule: [] }))).toContain("Choose at least one day.");
    expect(messages(regular({ schedule: undefined }))).toContain(
      "Choose at least one day.",
    );
    expect(
      messages(
        regular({
          schedule: [
            { day: "MON", going: "08:00" },
            { day: "MON", going: "09:00" },
          ],
        }),
      ).join(),
    ).toMatch(/Monday appears twice/);
  });
  it("rejects an event on a regular trip", () => {
    expect(
      messages(regular({ event: { name: "X Y", date: "2026-10-15" } })).join(),
    ).toMatch(/no event/);
  });
  it("rejects invalid times and flexibility values", () => {
    expect(
      schema.safeParse(
        regular({ schedule: [{ day: "MON", going: "25:00", leaving: "16:00" }] }),
      ).success,
    ).toBe(false);
    expect(
      schema.safeParse(
        regular({
          schedule: [{ day: "MON", going: "08:00", leaving: "16:00", goingFlex: 15 }],
        }),
      ).success,
    ).toBe(false);
    expect(
      schema.safeParse(
        regular({
          schedule: [{ day: "MON", going: "08:00", leaving: "16:00", goingFlex: -5 }],
        }),
      ).success,
    ).toBe(false);
  });
});

describe("direction rules", () => {
  it("TO_NUST needs a going time and rejects a leaving time", () => {
    const base = { direction: "TO_NUST" };
    expect(
      schema.safeParse(regular({ ...base, schedule: [{ day: "MON", going: "08:00" }] }))
        .success,
    ).toBe(true);
    expect(
      messages(regular({ ...base, schedule: [{ day: "MON", leaving: "16:00" }] })).join(),
    ).toMatch(/Monday: choose a time to travel to NUST/);
    expect(
      messages(
        regular({
          ...base,
          schedule: [{ day: "MON", going: "08:00", leaving: "16:00" }],
        }),
      ).join(),
    ).toMatch(/remove the leaving time/);
  });
  it("FROM_NUST needs a leaving time and rejects a going time", () => {
    const base = { direction: "FROM_NUST" };
    expect(
      schema.safeParse(regular({ ...base, schedule: [{ day: "MON", leaving: "16:00" }] }))
        .success,
    ).toBe(true);
    expect(
      messages(regular({ ...base, schedule: [{ day: "MON", going: "08:00" }] })).join(),
    ).toMatch(/choose a time to leave NUST/);
  });
  it("BOTH accepts a morning-only day, an evening-only day, or both, but not an empty day", () => {
    expect(
      schema.safeParse(
        regular({
          schedule: [
            { day: "MON", going: "08:00" },
            { day: "TUE", leaving: "17:00" },
            { day: "WED", going: "08:00", leaving: "16:00" },
          ],
        }),
      ).success,
    ).toBe(true);
    expect(messages(regular({ schedule: [{ day: "MON" }] })).join()).toMatch(
      /choose a going or leaving time/,
    );
  });
  it("ignores flexibility for a direction that has no time", () => {
    const r = schema.parse(
      regular({ schedule: [{ day: "MON", going: "08:00", leavingFlex: 30 }] }),
    );
    expect(r.slots[0]).toMatchObject({
      leavingMinutes: null,
      leavingFlexMinutes: null,
      goingFlexMinutes: 20,
    });
  });
});

describe("one-time / event trips", () => {
  it("accepts the plan's NUST concert example", () => {
    const r = schema.parse(event());
    expect(r).toMatchObject({
      tripType: "ONE_TIME",
      eventName: "NUST Concert",
      eventDate: "2026-10-15",
    });
    expect(r.slots).toEqual([
      {
        day: null,
        goingMinutes: null,
        leavingMinutes: 1200,
        goingFlexMinutes: null,
        leavingFlexMinutes: 20,
      },
    ]);
  });
  it("requires an event name and a valid, non-past date", () => {
    expect(schema.safeParse(event({}, { name: "" })).success).toBe(false);
    expect(messages(event({}, { date: "2026-10-01" })).join()).toMatch(/past/);
    expect(messages(event({}, { date: "2026-13-45" })).join()).toMatch(/valid/);
  });
  it("requires the event block and rejects a weekly schedule", () => {
    expect(messages({ role: "FIND", tripType: "ONE_TIME", direction: "BOTH" })).toContain(
      "Enter the event details.",
    );
    expect(
      messages(event({ schedule: [{ day: "MON", going: "08:00" }] })).join(),
    ).toMatch(/no weekly schedule/);
  });
  it("applies direction rules to the event times", () => {
    expect(messages(event({ direction: "TO_NUST" })).join()).toMatch(
      /choose a time to travel to NUST/,
    );
  });
});

describe("describeSchedule", () => {
  it("groups days that share times", () => {
    const lines = describeSchedule([
      { day: "WED", goingMinutes: 480, leavingMinutes: 960 },
      { day: "MON", goingMinutes: 480, leavingMinutes: 960 },
      { day: "TUE", goingMinutes: 510, leavingMinutes: null },
    ]);
    expect(lines).toEqual([
      "Mon, Wed · to NUST 8:00 AM · from NUST 4:00 PM",
      "Tue · to NUST 8:30 AM",
    ]);
  });
  it("describes an event slot without a day", () => {
    expect(
      describeSchedule([{ day: null, goingMinutes: null, leavingMinutes: 1200 }]),
    ).toEqual(["from NUST 8:00 PM"]);
  });
});
