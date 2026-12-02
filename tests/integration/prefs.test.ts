import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { alertStrongMatches } from "@/lib/matching/alerts";
import { findMatchFeed } from "@/lib/matching/service";
import {
  getPrefs,
  markMatchesSeen,
  setNotifyNewMatches,
  setPriorities,
} from "@/lib/profile/prefs-db";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { makeStudent, makeTrip, seedPlaces, type Actor } from "../helpers/scenario";

/**
 * What matters most (a ranking that changes the percentage), the "New" badge, and the optional
 * email for a strong new match. All run on a real database with the new columns.
 */
const NOW = new Date("2026-10-10T08:00:00Z");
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

let n = 0;
const person = (over: Record<string, unknown> = {}) =>
  makeStudent(tdb, `p${++n}.${Math.random()}@seecs.edu.pk`, {
    gender: "FEMALE",
    ...over,
  });
const seeker = {
  role: "FIND" as const,
  home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 2000 },
};
const feedFor = async (a: Actor, tripId: string) => {
  const f = await findMatchFeed(tdb.prisma, a.id, tripId, NOW);
  return [...f.suggested, ...f.others];
};

describe("preferences are stored and validated", () => {
  it("start empty, round-trip, and reject a bad ranking", async () => {
    const a = await person();
    expect(await getPrefs(tdb.prisma, a.id)).toEqual({
      priorities: [],
      matchesSeenAt: null,
      notifyNewMatches: false,
      matchEmailAt: null,
    });
    const order = ["fare", "vehicle", "time", "location", "destination"];
    await setPriorities(tdb.prisma, a.id, order);
    await setNotifyNewMatches(tdb.prisma, a.id, true);
    const p = await getPrefs(tdb.prisma, a.id);
    expect(p.priorities).toEqual(order);
    expect(p.notifyNewMatches).toBe(true);
    await expect(setPriorities(tdb.prisma, a.id, ["fare", "fare"])).rejects.toThrow();
    await setPriorities(tdb.prisma, a.id, []);
    expect((await getPrefs(tdb.prisma, a.id)).priorities).toEqual([]);
  });
});

describe("times are stored as UTC whatever the server's zone", () => {
  it("reads back exactly what was written", async () => {
    const a = await person();
    const at = new Date("2026-11-22T08:30:15.123Z");
    await markMatchesSeen(tdb.prisma, a.id, at);
    expect((await getPrefs(tdb.prisma, a.id)).matchesSeenAt?.toISOString()).toBe(
      at.toISOString(),
    );
    const row = await tdb.prisma.$queryRawUnsafe<{ t: string }[]>(
      `SELECT to_char("matchesSeenAt", 'YYYY-MM-DD"T"HH24:MI:SS') AS t FROM "Student" WHERE id = $1`,
      a.id,
    );
    expect(row[0]!.t).toBe("2026-11-22T08:30:15");
  });
});

describe("a ranking changes the percentage, for both students", () => {
  it("putting timing last raises the score of a pair whose times are a little apart", async () => {
    const p = await person();
    const s = await person();
    await makeTrip(tdb, p, { role: "OFFER", going: "08:00" });
    const st = await makeTrip(tdb, s, { ...seeker, going: "08:18" });
    const before = (await feedFor(s, st))[0]!.score;
    await setPriorities(tdb.prisma, s.id, [
      "location",
      "destination",
      "vehicle",
      "fare",
      "time",
    ]);
    const after = (await feedFor(s, st))[0]!.score;
    expect(after).toBeGreaterThan(before);
  });

  it("is the same percentage from the other side", async () => {
    const p = await person();
    const s = await person();
    const pt = await makeTrip(tdb, p, { role: "OFFER", going: "08:00" });
    const st = await makeTrip(tdb, s, { ...seeker, going: "08:18" });
    await setPriorities(tdb.prisma, s.id, [
      "location",
      "destination",
      "vehicle",
      "fare",
      "time",
    ]);
    expect((await feedFor(p, pt))[0]!.score).toBe((await feedFor(s, st))[0]!.score);
  });
});

describe("the New badge", () => {
  it("shows only for matches that appeared after the last visit, never before the first", async () => {
    const p = await person();
    const s = await person();
    await makeTrip(tdb, p, { role: "OFFER" });
    const st = await makeTrip(tdb, s, seeker);
    expect((await feedFor(s, st))[0]!.isNew).toBe(false); // never visited
    await markMatchesSeen(tdb.prisma, s.id, new Date("2020-01-01T00:00:00Z"));
    expect((await feedFor(s, st))[0]!.isNew).toBe(true); // appeared since
    await markMatchesSeen(tdb.prisma, s.id, new Date("2100-01-01T00:00:00Z"));
    expect((await feedFor(s, st))[0]!.isNew).toBe(false); // seen
  });
});

describe("the strong-match email", () => {
  const setup = async (notify: boolean) => {
    const p = await person();
    const s = await person();
    await makeTrip(tdb, p, { role: "OFFER" });
    const st = await makeTrip(tdb, s, seeker);
    if (notify) await setNotifyNewMatches(tdb.prisma, p.id, true);
    return { p, s, st };
  };

  it("goes only to students who opted in, and says nothing about who", async () => {
    const { s, st } = await setup(true);
    const notify = vi.fn(async () => undefined);
    expect(await alertStrongMatches(tdb.prisma, notify, s.id, st, NOW)).toBe(1);
    expect(notify).toHaveBeenCalledTimes(1);
    const event = notify.mock.calls[0] as unknown as [{ type: string; to: unknown[] }];
    expect(event[0].type).toBe("STRONG_MATCH");
    expect(event[0].to).toHaveLength(1);
  });

  it("is never sent to someone who did not opt in", async () => {
    const { s, st } = await setup(false);
    const notify = vi.fn(async () => undefined);
    expect(await alertStrongMatches(tdb.prisma, notify, s.id, st, NOW)).toBe(0);
    expect(notify).not.toHaveBeenCalled();
  });

  it("is limited to one a day per student", async () => {
    const { s, st } = await setup(true);
    const notify = vi.fn(async () => undefined);
    expect(await alertStrongMatches(tdb.prisma, notify, s.id, st, NOW)).toBe(1);
    expect(await alertStrongMatches(tdb.prisma, notify, s.id, st, NOW)).toBe(0);
    const later = new Date(NOW.getTime() + 25 * 3_600_000);
    expect(await alertStrongMatches(tdb.prisma, notify, s.id, st, later)).toBe(1);
  });
});
