import { describe, expect, it } from "vitest";
import { weightedScore } from "./score";
import {
  anywhere,
  at,
  campusAt,
  providerTrip,
  sector,
  seekerTrip,
  slot,
} from "./fixtures";
import {
  compareMatches,
  findAllMatches,
  isSameEvent,
  matchAgainst,
  matchTrips,
  normalizeEventName,
  type PairMatch,
} from "./pair";

const ok = (r: ReturnType<typeof matchTrips>): PairMatch => {
  if (!r.match) throw new Error(`expected a match, got ${r.reason}`);
  return r;
};
const reasonOf = (r: ReturnType<typeof matchTrips>) => (r.match ? "match" : r.reason);

describe("regular trips: compatible days (plan section 31)", () => {
  // Provider: Mon, Tue, Wed, Thu going to NUST. Seeker: Mon, Wed, Fri.
  const provider = providerTrip({
    direction: "TO_NUST",
    slots: ["MON", "TUE", "WED", "THU"].map((d) => slot(d as never, at(8), null)),
  });
  const seeker = seekerTrip({
    direction: "TO_NUST",
    slots: ["MON", "WED", "FRI"].map((d) => slot(d as never, at(8, 10), null)),
  });

  it("matches on the days they share and says which (a partial match is 'good', not 'strong')", () => {
    const m = ok(matchTrips(provider, seeker));
    expect(m.compatibleDays).toEqual(["MON", "WED"]);
    expect(m.summary).toEqual(["Going to NUST: Monday & Wednesday (good match)"]);
    expect(m.explanation.map((l) => l.text)).toContain(
      "Compatible days: Monday & Wednesday",
    );
  });
  it("reports that it covers only part of what the seeker asked for", () => {
    const m = ok(matchTrips(provider, seeker));
    expect(m.explanation).toContainEqual({
      ok: false,
      text: "Works for 2 of 3 requested trips",
    });
    expect(m.legs[0]).toMatchObject({
      wanted: 3,
      coverage: 0.6667,
      missingDays: ["FRI"],
    });
  });
  it("scores a full-week match higher than a partial one (coverage), but a partial one still matches", () => {
    const full = ok(
      matchTrips(
        providerTrip({
          direction: "TO_NUST",
          slots: ["MON", "TUE", "WED", "THU", "FRI"].map((d) =>
            slot(d as never, at(8), null),
          ),
        }),
        seeker,
      ),
    );
    const partial = ok(matchTrips(provider, seeker));
    expect(full.score).toBeGreaterThan(partial.score);
    expect(partial.score).toBeGreaterThan(50);
  });
  it("is independent of the order the days were saved in", () => {
    const shuffled = seekerTrip({
      direction: "TO_NUST",
      slots: ["FRI", "WED", "MON"].map((d) => slot(d as never, at(8, 10), null)),
    });
    expect(ok(matchTrips(provider, shuffled)).compatibleDays).toEqual(["MON", "WED"]);
    expect(ok(matchTrips(provider, shuffled)).score).toBe(
      ok(matchTrips(provider, seeker)).score,
    );
  });
  it("does not match when they share no day at all", () => {
    const weekend = seekerTrip({
      direction: "TO_NUST",
      slots: [slot("SAT", at(8), null), slot("SUN", at(8), null)],
    });
    expect(reasonOf(matchTrips(provider, weekend))).toBe("NO_COMPATIBLE_TIME");
  });
  it("compares each day on its own times", () => {
    const p = providerTrip({
      direction: "TO_NUST",
      slots: [slot("MON", at(8), null), slot("TUE", at(8, 30), null)],
    });
    const s = seekerTrip({
      direction: "TO_NUST",
      slots: [slot("MON", at(8, 10), null), slot("TUE", at(11), null)],
    });
    const m = ok(matchTrips(p, s));
    expect(m.compatibleDays).toEqual(["MON"]); // Tuesday is 2.5 hours apart
    expect(m.legs[0].tooFar.map((x) => x.day)).toEqual(["TUE"]);
  });
});

describe("morning and evening are independent (plan section 32)", () => {
  const provider = providerTrip({
    direction: "BOTH",
    slots: [slot("MON", at(8), at(16)), slot("TUE", at(8), at(16))],
  });
  it("is a strong morning match and a poor evening one, so it is a morning-only match", () => {
    // Morning 8:00 vs 8:15 (fine). Evening 4:00 PM vs 5:30 PM (90 minutes, beyond both +/-20).
    const seeker = seekerTrip({
      direction: "BOTH",
      slots: [slot("MON", at(8, 15), at(17, 30)), slot("TUE", at(8, 15), at(17, 30))],
    });
    const m = ok(matchTrips(provider, seeker));
    const [to, from] = m.legs;
    expect(to.leg).toBe("TO_NUST");
    expect(to.compatible).toHaveLength(2);
    expect(to.strength).toBe("STRONG");
    expect(from.leg).toBe("FROM_NUST");
    expect(from.compatible).toHaveLength(0);
    expect(from.strength).toBe("NONE");
    expect(from.score).toBe(0);
    expect(m.summary).toEqual([
      "Going to NUST: Monday & Tuesday (strong match)",
      "Leaving NUST: not compatible",
    ]);
    expect(m.explanation.map((l) => l.text)).toContain(
      "Leaving NUST: times are too far apart",
    );
  });
  it("scores a pair that works both ways higher than a morning-only pair", () => {
    const both = ok(
      matchTrips(
        provider,
        seekerTrip({
          direction: "BOTH",
          slots: [slot("MON", at(8, 15), at(16, 10)), slot("TUE", at(8, 15), at(16, 10))],
        }),
      ),
    );
    const morningOnly = ok(
      matchTrips(
        provider,
        seekerTrip({
          direction: "BOTH",
          slots: [slot("MON", at(8, 15), at(17, 30)), slot("TUE", at(8, 15), at(17, 30))],
        }),
      ),
    );
    expect(both.score).toBeGreaterThan(morningOnly.score);
    expect(morningOnly.score).toBeGreaterThan(60);
  });
  it("is an evening-only match when only the return works", () => {
    const seeker = seekerTrip({
      direction: "BOTH",
      slots: [slot("MON", at(10), at(16, 10))],
    });
    const m = ok(matchTrips(provider, seeker));
    expect(m.legs.find((l) => l.leg === "TO_NUST")!.strength).toBe("NONE");
    expect(m.legs.find((l) => l.leg === "FROM_NUST")!.compatible).toHaveLength(1);
    expect(m.compatibleDays).toEqual(["MON"]);
  });
  it("matches only one direction when the other side only covers one (a seeker wanting both ways)", () => {
    const toOnly = providerTrip({
      direction: "TO_NUST",
      slots: [slot("MON", at(8), null)],
    });
    const seeker = seekerTrip({
      direction: "BOTH",
      slots: [slot("MON", at(8, 5), at(16))],
    });
    const m = ok(matchTrips(toOnly, seeker));
    expect(m.legs.map((l) => l.leg)).toEqual(["TO_NUST"]);
    expect(m.explanation).toContainEqual({
      ok: false,
      text: "Covers going to NUST only",
    });
    expect(m.legs[0].strength).toBe("STRONG"); // the leg that is offered works perfectly
    expect(m.coverage).toBe(0.5); // but it serves only half of what the seeker needs
    expect(m.score).toBeGreaterThan(70);
    expect(m.score).toBeLessThan(85);
  });
  it("says 'leaving NUST only' when the provider only covers the return", () => {
    const fromOnly = providerTrip({
      direction: "FROM_NUST",
      slots: [slot("MON", null, at(16))],
    });
    const seeker = seekerTrip({
      direction: "BOTH",
      slots: [slot("MON", at(8), at(16, 5))],
    });
    expect(ok(matchTrips(fromOnly, seeker)).explanation).toContainEqual({
      ok: false,
      text: "Covers leaving NUST only",
    });
  });
  it("gives up when neither direction works", () => {
    const seeker = seekerTrip({
      direction: "BOTH",
      slots: [slot("MON", at(12), at(21))],
    });
    expect(reasonOf(matchTrips(provider, seeker))).toBe("NO_COMPATIBLE_TIME");
  });
});

describe("flexibility turns a miss into a match", () => {
  const provider = providerTrip({
    direction: "TO_NUST",
    slots: [slot("MON", at(8), null, 20)],
  });
  it("fails at +/-20 for a 45 minute gap and works once either side allows +/-60", () => {
    expect(
      reasonOf(
        matchTrips(
          provider,
          seekerTrip({ direction: "TO_NUST", slots: [slot("MON", at(8, 45), null, 20)] }),
        ),
      ),
    ).toBe("NO_COMPATIBLE_TIME");
    expect(
      matchTrips(
        provider,
        seekerTrip({ direction: "TO_NUST", slots: [slot("MON", at(8, 45), null, 60)] }),
      ).match,
    ).toBe(true);
    expect(
      matchTrips(
        providerTrip({ direction: "TO_NUST", slots: [slot("MON", at(8), null, 60)] }),
        seekerTrip({ direction: "TO_NUST", slots: [slot("MON", at(8, 45), null, 20)] }),
      ).match,
    ).toBe(true);
  });
  it("'as flexible as possible' on one side always finds a time", () => {
    expect(
      matchTrips(
        provider,
        seekerTrip({ direction: "TO_NUST", slots: [slot("MON", at(15), null, null)] }),
      ).match,
    ).toBe(true);
  });
});

describe("one-time and event trips (plan sections 12, 33, 60)", () => {
  // Plan: provider, NUST Concert, 15 October, return 8:00 PM, home G-13/1, +/-20.
  const ev = (over: object = {}) => ({
    tripType: "ONE_TIME" as const,
    direction: "FROM_NUST" as const,
    eventName: "NUST Concert",
    eventDate: "2026-10-15",
    ...over,
  });
  const provider = providerTrip({ ...ev(), slots: [slot(null, null, at(20), null, 20)] });
  const seeker = seekerTrip({
    ...ev(),
    home: [sector("G-13/1", 2000, true)],
    slots: [slot(null, null, at(20, 15), null, 20)],
  });

  it("is a strong match for the same event, date and nearby time, with a bonus and a clear explanation", () => {
    const m = ok(matchTrips(provider, seeker));
    expect(m.sameEvent).toBe(true);
    expect(m.score).toBeGreaterThanOrEqual(90);
    expect(m.compatibleDays).toEqual([]);
    expect(m.explanation[0]).toEqual({ ok: true, text: "Same event: NUST Concert" });
    expect(m.summary).toEqual(["Leaving NUST: the event day (strong match)"]);
  });
  it("gives the same event a bonus over an otherwise identical different event", () => {
    const other = ok(
      matchTrips(
        provider,
        seekerTrip({
          ...ev({ eventName: "Robotics Workshop" }),
          home: [sector("G-13/1", 2000, true)],
          slots: [slot(null, null, at(20, 15), null, 20)],
        }),
      ),
    );
    const same = ok(matchTrips(provider, seeker));
    expect(other.sameEvent).toBe(false);
    expect(same.score).toBe(other.score + 5);
  });
  it("does not reject a different event name on the same date (the plan's soft rule)", () => {
    expect(
      matchTrips(
        provider,
        seekerTrip({
          ...ev({ eventName: "Society dinner" }),
          slots: [slot(null, null, at(20, 5), null, 20)],
        }),
      ).match,
    ).toBe(true);
  });
  it("rejects a different date", () => {
    expect(
      reasonOf(
        matchTrips(
          provider,
          seekerTrip({
            ...ev({ eventDate: "2026-10-16" }),
            slots: [slot(null, null, at(20, 15), null, 20)],
          }),
        ),
      ),
    ).toBe("EVENT_DATE");
  });
  it("rejects an event against a regular trip", () => {
    expect(
      reasonOf(
        matchTrips(
          provider,
          seekerTrip({
            direction: "FROM_NUST",
            slots: [slot("MON", null, at(20), null, 20)],
          }),
        ),
      ),
    ).toBe("TRIP_TYPE");
  });
  it("still needs the times to work", () => {
    expect(
      reasonOf(
        matchTrips(
          provider,
          seekerTrip({ ...ev(), slots: [slot(null, null, at(22), null, 20)] }),
        ),
      ),
    ).toBe("NO_COMPATIBLE_TIME");
  });
  it("never goes above 100", () => {
    const perfect = ok(
      matchTrips(
        providerTrip({
          ...ev(),
          home: [sector("G-13/1", 2000, true)],
          slots: [slot(null, null, at(20), null, 20)],
        }),
        seekerTrip({
          ...ev(),
          home: [sector("G-13/1", 2000, true)],
          slots: [slot(null, null, at(20), null, 20)],
          fareMin: 400,
          fareMax: 500,
        }),
      ),
    );
    expect(perfect.score).toBeLessThanOrEqual(100);
  });
});

describe("event name matching", () => {
  const e = (name: string | null, date = "2026-10-15") => ({
    eventName: name,
    eventDate: date,
  });
  it("tidies case, punctuation and spacing", () => {
    expect(normalizeEventName("  NUST   Concert!! ")).toBe("nust concert");
    expect(isSameEvent(e("NUST Concert"), e("nust concert!"))).toBe(true);
  });
  it("accepts a longer name that contains every word of the shorter (two or more words)", () => {
    expect(isSameEvent(e("NUST Concert"), e("NUST Annual Concert 2026"))).toBe(true);
  });
  it("does not treat one common word as the same event", () => {
    expect(isSameEvent(e("Concert"), e("NUST Concert"))).toBe(false);
    expect(isSameEvent(e("NUST Concert"), e("NUST Hackathon"))).toBe(false);
  });
  it("needs the same date and real names", () => {
    expect(isSameEvent(e("NUST Concert"), e("NUST Concert", "2026-10-16"))).toBe(false);
    expect(isSameEvent(e(null), e(null))).toBe(false);
    expect(isSameEvent(e(""), e("NUST Concert"))).toBe(false);
  });
});

describe("rejections carry a reason", () => {
  const provider = providerTrip({
    direction: "TO_NUST",
    slots: [slot("MON", at(8), null)],
  });
  const seeker = seekerTrip({ direction: "TO_NUST", slots: [slot("MON", at(8), null)] });
  it("passes hard-rule reasons through", () => {
    expect(reasonOf(matchTrips(provider, { ...seeker, gender: "MALE" }))).toBe("GENDER");
    expect(reasonOf(matchTrips({ ...provider, seatsAvailable: 0 }, seeker))).toBe("FULL");
    expect(
      reasonOf(matchTrips({ ...provider, fareMin: 600, fareMax: 700 }, seeker)),
    ).toBe("FARE_NO_OVERLAP");
  });
  it("says when the home areas are too far apart for either reach", () => {
    const far = seekerTrip({
      direction: "TO_NUST",
      slots: [slot("MON", at(8), null)],
      home: [sector("I-10", 500, true)],
    });
    expect(
      reasonOf(
        matchTrips(
          providerTrip({
            direction: "TO_NUST",
            slots: [slot("MON", at(8), null)],
            home: [sector("G-13/1", 500, true)],
          }),
          far,
        ),
      ),
    ).toBe("LOCATION_TOO_FAR");
  });
});

describe("explanations stay private and clear", () => {
  const provider = providerTrip({
    direction: "BOTH",
    campus: campusAt("DEPT_SEECS"),
    slots: [slot("MON", at(8), at(16))],
  });
  const seeker = seekerTrip({
    direction: "BOTH",
    slots: [slot("MON", at(8, 15), at(16, 10))],
  });
  it("contains place, time and compatibility lines for the plan's example", () => {
    const text = ok(matchTrips(provider, seeker)).explanation.map((l) => l.text);
    expect(text).toContain("Fare ranges overlap");
    expect(text).toContain("Vehicle preference compatible");
    expect(text).toContain("Morning times 15 minutes apart, within your flexibility");
    expect(text).toContain("Afternoon times 10 minutes apart, within your flexibility");
    expect(text).toContain("Compatible days: Monday");
    expect(
      text.some((t) => /^Pickup areas about \d\.\d km apart$|^Same pickup area$/.test(t)),
    ).toBe(true);
  });
  it("never reveals fares, coordinates, names or emails", () => {
    const all =
      ok(matchTrips(provider, seeker))
        .explanation.map((l) => l.text)
        .join(" | ") + ok(matchTrips(provider, seeker)).summary.join(" | ");
    expect(all).not.toMatch(/Rs|\b(400|450|350|500)\b|33\.\d|72\.\d|lat|lng|@|student/i);
  });
});

describe("ranking", () => {
  const provider = providerTrip({
    direction: "TO_NUST",
    slots: [slot("MON", at(8), null), slot("TUE", at(8), null)],
    home: [sector("G-13/1", 3000, true)],
  });
  const mk = (
    id: string,
    home: ReturnType<typeof sector>,
    minutes = at(8),
    days: ("MON" | "TUE")[] = ["MON"],
    over: object = {},
  ) =>
    seekerTrip({
      id,
      studentId: id,
      direction: "TO_NUST",
      home: [home],
      slots: days.map((d) => slot(d, minutes, null)),
      ...over,
    });

  it("puts the same sector at the same time first, then a neighbour, then a farther one", () => {
    const ranked = matchAgainst(provider, [
      mk("far", sector("I-10", 10000, true)),
      mk("near", sector("G-13/2", 1000, true)),
      mk("same", sector("G-13/1", 500, true)),
    ]);
    expect(ranked.map((c) => c.trip.id)).toEqual(["same", "near", "far"]);
  });
  it("prefers a closer time when places are equal", () => {
    const ranked = matchAgainst(provider, [
      mk("late", sector("G-13/1", 500, true), at(8, 20)),
      mk("exact", sector("G-13/1", 500, true), at(8)),
    ]);
    expect(ranked[0].trip.id).toBe("exact");
  });
  it("prefers more working days when everything else is equal", () => {
    const ranked = matchAgainst(provider, [
      mk("one", sector("G-13/1", 500, true), at(8), ["MON"]),
      mk("two", sector("G-13/1", 500, true), at(8), ["MON", "TUE"]),
    ]);
    expect(ranked[0].trip.id).toBe("two");
  });
  it("leaves out non-matches (other gender, no overlap, wrong side)", () => {
    const ranked = matchAgainst(provider, [
      mk("ok", sector("G-13/1", 500, true)),
      mk("male", sector("G-13/1", 500, true), at(8), ["MON"], { gender: "MALE" }),
      mk("dear", sector("G-13/1", 500, true), at(8), ["MON"], {
        fareMin: 900,
        fareMax: 950,
      }),
      providerTrip({ id: "other-provider" }),
    ]);
    expect(ranked.map((c) => c.trip.id)).toEqual(["ok"]);
  });
  it("works from the seeker's side too, ranking providers", () => {
    const seeker = mk("me", sector("G-13/2", 500, true));
    const providers = [
      providerTrip({
        id: "a",
        studentId: "a",
        direction: "TO_NUST",
        slots: [slot("MON", at(8, 20), null)],
        home: [sector("G-13/2", 500, true)],
      }),
      providerTrip({
        id: "b",
        studentId: "b",
        direction: "TO_NUST",
        slots: [slot("MON", at(8), null)],
        home: [sector("G-13/2", 500, true)],
      }),
    ];
    expect(matchAgainst(seeker, providers).map((c) => c.trip.id)).toEqual(["b", "a"]);
  });
  it("breaks ties deterministically (score, then working trips, then the smaller gap)", () => {
    const a = ok(matchTrips(provider, mk("a", sector("G-13/1", 500, true))));
    const b = { ...a, gapKm: a.gapKm + 1 };
    expect(compareMatches(a, b)).toBeLessThan(0);
    expect(compareMatches(b, a)).toBeGreaterThan(0);
  });
  it("findAllMatches pairs every provider with every seeker, best first, with a minimum score", () => {
    const all = findAllMatches([
      provider,
      mk("s1", sector("G-13/1", 500, true)),
      mk("s2", sector("G-13/2", 1000, true)),
      mk("s3", sector("I-10", 500, true)),
    ]);
    expect(all.map((m) => m.seeker.id)).toEqual(["s1", "s2"]); // s3 is too far
    expect(
      findAllMatches(
        [
          provider,
          mk("s1", sector("G-13/1", 500, true)),
          mk("s2", sector("G-13/2", 1000, true)),
        ],
        95,
      ).map((m) => m.seeker.id),
    ).toEqual(["s1"]);
  });
});

describe("anywhere at NUST", () => {
  it("matches a named provider place with a seeker who accepts anywhere, slightly below a shared place", () => {
    const slots = [slot("MON", at(8), null)];
    const p = providerTrip({
      direction: "TO_NUST",
      slots,
      campus: campusAt("DEPT_SEECS"),
    });
    const specific = ok(
      matchTrips(
        p,
        seekerTrip({ direction: "TO_NUST", slots, campus: campusAt("DEPT_SEECS") }),
      ),
    );
    const open = ok(
      matchTrips(p, seekerTrip({ direction: "TO_NUST", slots, campus: anywhere })),
    );
    expect(specific.explanation.map((l) => l.text)).toContain("Same place at NUST");
    expect(open.score).toBeLessThan(specific.score);
  });
});

describe("coverage scales the whole score (how much of what the seeker needs actually works)", () => {
  const seeker = seekerTrip({
    direction: "BOTH",
    slots: ["MON", "TUE"].map((d) => slot(d as never, at(8, 5), at(16, 5))),
  });
  const bothWays = providerTrip({
    direction: "BOTH",
    slots: ["MON", "TUE"].map((d) => slot(d as never, at(8), at(16))),
  });

  it("is 1 when everything the seeker wants works, and the score is not reduced", () => {
    const m = ok(matchTrips(bothWays, seeker));
    expect(m.coverage).toBe(1);
    // Full coverage applies no reduction: the score is exactly the weighted factors.
    expect(m.score).toBe(weightedScore(m.factors));
  });
  it("ranks a driver who covers both directions above one who covers only one", () => {
    const toOnly = providerTrip({
      id: "to",
      studentId: "to",
      direction: "TO_NUST",
      slots: ["MON", "TUE"].map((d) => slot(d as never, at(8), null)),
    });
    const both = { ...bothWays, id: "both", studentId: "both" };
    expect(matchAgainst(seeker, [toOnly, both]).map((c) => c.trip.id)).toEqual([
      "both",
      "to",
    ]);
  });
  it("makes a half-covered pair score clearly lower than a fully covered one (about 15 percent lower)", () => {
    const full = ok(matchTrips(bothWays, seeker));
    const half = ok(
      matchTrips(
        providerTrip({
          direction: "BOTH",
          slots: ["MON", "TUE"].map((d) => slot(d as never, at(8), at(20, 30))),
        }),
        seeker,
      ),
    ); // evenings do not work
    expect(half.coverage).toBe(0.5);
    expect(full.score - half.score).toBeGreaterThanOrEqual(10);
    expect(half.score).toBeGreaterThan(60);
  });
  it("still lets a direction be labelled strong on its own while the overall pair is only good", () => {
    const half = ok(
      matchTrips(
        providerTrip({
          direction: "BOTH",
          slots: ["MON", "TUE"].map((d) => slot(d as never, at(8), at(20, 30))),
        }),
        seeker,
      ),
    );
    expect(half.legs.find((l) => l.leg === "TO_NUST")!.strength).toBe("STRONG");
    expect(half.score).toBeLessThan(85);
  });
  it("counts requested trips per day and direction", () => {
    const m = ok(
      matchTrips(
        providerTrip({ direction: "BOTH", slots: [slot("MON", at(8), at(16))] }),
        seeker,
      ),
    );
    expect(m.coverage).toBe(0.5); // Monday both ways works; Tuesday both ways is missing: 2 of 4
    expect(m.explanation).toContainEqual({
      ok: false,
      text: "Works for 2 of 4 requested trips",
    });
  });
});

describe("regression: flexibility decides feasibility, closeness decides ranking", () => {
  // Found while building the feeds: a student 4.3 km away who says "I'll go anywhere, any time" used
  // to outrank a neighbour 0.8 km away, because the score only measured fit inside stated flexibility.
  const provider = providerTrip({
    direction: "TO_NUST",
    slots: [slot("MON", at(8), null, 20)],
    home: [sector("G-13/1", 3000, true)],
  });
  const seeker = (
    id: string,
    home: string,
    reach: number | null,
    minutes: number,
    flex: number | null,
  ) =>
    seekerTrip({
      id,
      studentId: id,
      direction: "TO_NUST",
      slots: [slot("MON", minutes, null, flex)],
      home: [sector(home, reach, true)],
    });

  it("ranks a nearby, well-timed student above a faraway one who accepts anything", () => {
    const ranked = matchAgainst(provider, [
      seeker("far", "G-11", null, at(8, 20), null),
      seeker("near", "G-13/2", 1000, at(8, 10), 20),
      seeker("same", "G-13/1", 500, at(8), 20),
    ]);
    expect(ranked.map((c) => c.trip.id)).toEqual(["same", "near", "far"]);
    expect(ranked[0].result.score).toBeGreaterThan(ranked[1].result.score);
    expect(ranked[1].result.score).toBeGreaterThan(ranked[2].result.score);
  });
  it("still matches the flexible faraway student (flexibility makes it feasible), just lower", () => {
    const far = ok(matchTrips(provider, seeker("far", "G-11", null, at(8, 20), null)));
    expect(far.score).toBeGreaterThan(70);
  });
  it("a time that is really closer scores higher even when the other student is far more flexible", () => {
    const close = ok(matchTrips(provider, seeker("c", "G-13/1", 500, at(8, 5), 10)));
    const flexible = ok(matchTrips(provider, seeker("f", "G-13/1", 500, at(10), null)));
    expect(close.score).toBeGreaterThan(flexible.score);
  });
});
