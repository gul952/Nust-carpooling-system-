import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { expireStaleRequests, MAX_OPEN_REQUESTS_PER_TRIP } from "@/lib/matching/expiry";
import { requestMatch } from "@/lib/matching/requests";
import { findMatchFeed } from "@/lib/matching/service";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { makeStudent, makeTrip, seedPlaces, type Actor } from "../helpers/scenario";

/**
 * The matching improvements, through the same code the pages use: partial matches are never
 * suggested, fares that just miss are kept, unanswered requests expire after a week, and one trip
 * cannot have more than a handful of requests out at once.
 */
const NOW = new Date("2026-10-10T08:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
let tdb: TestDb;

beforeAll(async () => {
  tdb = await createTestDb();
  await seedPlaces(tdb);
});
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
});

const feed = (a: Actor, tripId: string, now = NOW) =>
  findMatchFeed(tdb.prisma, a.id, tripId, now);
const all = async (a: Actor, tripId: string) => {
  const f = await feed(a, tripId);
  return [...f.suggested, ...f.others];
};

let n = 0;
const person = (over: Record<string, unknown> = {}) =>
  makeStudent(tdb, `x${++n}.${Math.random()}@seecs.edu.pk`, {
    gender: "FEMALE",
    ...over,
  });
const seekerSpec = {
  role: "FIND" as const,
  home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 2000 },
};

describe("partial matches", () => {
  it("are listed under 'other' with the partial flag, never under Suggested", async () => {
    const p = await person();
    const s = await person();
    // The driver offers one day; the seeker needs all five, both ways: 1 of 10 trips.
    const pt = await makeTrip(tdb, p, {
      role: "OFFER",
      days: ["MON"],
      direction: "TO_NUST",
    });
    const st = await makeTrip(tdb, s, {
      ...seekerSpec,
      days: ["MON", "TUE", "WED", "THU", "FRI"],
      direction: "BOTH",
    });
    const f = await feed(s, st);
    expect(f.suggested).toEqual([]);
    expect(f.others.map((c) => c.tripId)).toEqual([pt]);
    expect(f.others[0].partial).toBe(true);
  });

  it("a pair that covers at least half of what is needed can still be suggested", async () => {
    const p = await person();
    const s = await person();
    const pt = await makeTrip(tdb, p, {
      role: "OFFER",
      days: ["MON", "TUE", "WED"],
      direction: "TO_NUST",
    });
    const st = await makeTrip(tdb, s, {
      ...seekerSpec,
      days: ["MON", "TUE", "WED", "THU"],
    });
    const f = await feed(s, st);
    expect(f.suggested.map((c) => c.tripId)).toEqual([pt]);
    expect(f.suggested[0].partial).toBe(false);
  });
});

describe("fares that just miss", () => {
  it("are kept within Rs 50, say so, and lose the fare points", async () => {
    const p = await person();
    const s = await person();
    const pt = await makeTrip(tdb, p, { role: "OFFER", fare: [400, 500] });
    const overlapping = await person();
    const ot = await makeTrip(tdb, overlapping, { role: "OFFER", fare: [350, 450] });
    const st = await makeTrip(tdb, s, { ...seekerSpec, fare: [530, 600] });
    const cards = await all(s, st);
    const close = cards.find((c) => c.tripId === pt)!;
    expect(close).toBeDefined();
    expect(close.explanation.map((l) => l.text)).toContain(
      "Fare ranges are close but do not overlap",
    );
    expect(cards.map((c) => c.tripId)).not.toContain(ot); // 80 apart is too far
    const text = JSON.stringify(close);
    // The numbers stay private. Match them only as standalone values: the card also holds random
    // ids (cuid), which can contain "400" or "500" by chance and made this test fail now and then.
    expect(text).not.toMatch(/(?<![A-Za-z0-9])(530|600|400|500)(?![A-Za-z0-9])/);
  });

  it("are rejected beyond Rs 50", async () => {
    const p = await person();
    const s = await person();
    await makeTrip(tdb, p, { role: "OFFER", fare: [400, 500] });
    const st = await makeTrip(tdb, s, { ...seekerSpec, fare: [551, 600] });
    expect(await all(s, st)).toEqual([]);
  });
});

describe("requests that nobody answers", () => {
  async function requested(at: Date) {
    const p = await person();
    const s = await person();
    const pt = await makeTrip(tdb, p, { role: "OFFER" });
    const st = await makeTrip(tdb, s, seekerSpec);
    const r = await requestMatch(tdb.prisma, s, st, pt, undefined, at);
    return { p, s, pt, st, matchId: r.matchId };
  }

  it("expire after 7 days: the row disappears and the pair can be asked again", async () => {
    const { p, s, pt, st, matchId } = await requested(new Date(NOW.getTime() - 8 * DAY));
    // Looking at the feed drops the stale request first, so the card has no status again.
    const card = (await all(s, st)).find((c) => c.tripId === pt)!;
    expect(card.status).toBeNull();
    expect(await tdb.prisma.match.findUnique({ where: { id: matchId } })).toBeNull();
    // ...and a new request works, from either side.
    const again = await requestMatch(tdb.prisma, p, pt, st, undefined, NOW);
    expect(again.outcome).toBe("REQUESTED");
  });

  it("are kept for 7 days", async () => {
    const { s, st, pt, matchId } = await requested(new Date(NOW.getTime() - 6 * DAY));
    const card = (await all(s, st)).find((c) => c.tripId === pt)!;
    expect(card.status).toBe("REQUEST_SENT");
    expect(await tdb.prisma.match.findUnique({ where: { id: matchId } })).not.toBeNull();
  });

  it("never remove a confirmed carpool, a declined pair or someone else's request", async () => {
    const a = await requested(new Date(NOW.getTime() - 30 * DAY));
    await tdb.prisma.match.update({
      where: { id: a.matchId },
      data: {
        status: "CONFIRMED",
        confirmedAt: new Date(),
        providerAcceptedAt: new Date(),
        seekerAcceptedAt: new Date(),
      },
    });
    const b = await requested(new Date(NOW.getTime() - 30 * DAY));
    await tdb.prisma.match.update({
      where: { id: b.matchId },
      data: { status: "DECLINED" },
    });
    const c = await requested(new Date(NOW.getTime() - 30 * DAY));
    // A stranger's sweep touches only their own rows.
    const stranger = await person();
    expect(await expireStaleRequests(tdb.prisma, stranger.id, NOW)).toBe(0);
    expect(await expireStaleRequests(tdb.prisma, c.s.id, NOW)).toBe(1);
    expect(await tdb.prisma.match.count()).toBe(2);
    expect(
      await tdb.prisma.match.findUnique({ where: { id: a.matchId } }),
    ).not.toBeNull();
    expect(
      await tdb.prisma.match.findUnique({ where: { id: b.matchId } }),
    ).not.toBeNull();
  });
});

describe("the cap on open requests", () => {
  it(`a trip can have ${MAX_OPEN_REQUESTS_PER_TRIP} requests waiting, not more`, async () => {
    const s = await person();
    const st = await makeTrip(tdb, s, seekerSpec);
    const providers: string[] = [];
    for (let i = 0; i <= MAX_OPEN_REQUESTS_PER_TRIP; i++)
      providers.push(await makeTrip(tdb, await person(), { role: "OFFER" }));
    for (const pt of providers.slice(0, MAX_OPEN_REQUESTS_PER_TRIP))
      expect((await requestMatch(tdb.prisma, s, st, pt, undefined, NOW)).outcome).toBe(
        "REQUESTED",
      );
    await expect(
      requestMatch(
        tdb.prisma,
        s,
        st,
        providers[MAX_OPEN_REQUESTS_PER_TRIP],
        undefined,
        NOW,
      ),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("withdrawing one makes room again", async () => {
    const s = await person();
    const st = await makeTrip(tdb, s, seekerSpec);
    const made: string[] = [];
    for (let i = 0; i < MAX_OPEN_REQUESTS_PER_TRIP; i++) {
      const pt = await makeTrip(tdb, await person(), { role: "OFFER" });
      made.push((await requestMatch(tdb.prisma, s, st, pt, undefined, NOW)).matchId);
    }
    const another = await makeTrip(tdb, await person(), { role: "OFFER" });
    await expect(
      requestMatch(tdb.prisma, s, st, another, undefined, NOW),
    ).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    await tdb.prisma.match.update({
      where: { id: made[0] },
      data: { status: "CANCELLED" },
    });
    expect((await requestMatch(tdb.prisma, s, st, another, undefined, NOW)).outcome).toBe(
      "REQUESTED",
    );
  });

  it("saying yes to a request you received is never capped", async () => {
    const s = await person();
    const st = await makeTrip(tdb, s, { ...seekerSpec, days: ["MON", "TUE"] });
    for (let i = 0; i < MAX_OPEN_REQUESTS_PER_TRIP; i++) {
      const pt = await makeTrip(tdb, await person(), { role: "OFFER", days: ["MON"] });
      await requestMatch(tdb.prisma, s, st, pt, undefined, NOW);
    }
    const sixth = await person();
    const sixthTrip = await makeTrip(tdb, sixth, { role: "OFFER", days: ["TUE"] });
    await requestMatch(tdb.prisma, sixth, sixthTrip, st, undefined, NOW);
    const accepted = await requestMatch(tdb.prisma, s, st, sixthTrip, undefined, NOW);
    expect(accepted.outcome).toBe("ACCEPTED");
    expect(accepted.status).toBe("CONFIRMED");
  });
});
