import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEPARTMENTS } from "../../prisma/seed-data";
import { verifyPassword } from "@/lib/auth/password";
import { toMatchTrip } from "@/lib/matching/adapter";
import { matchTrips } from "@/lib/matching/pair";
import { requestMatch, respondToMatch } from "@/lib/matching/requests";
import { listMyMatches } from "@/lib/matching/reveal";
import { findMatchFeed, matchInclude } from "@/lib/matching/service";
import { isAllowedEmailDomain } from "@/lib/nust-email";
import { getModeImpact, setMode } from "@/lib/profile/service";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { makeStudent, makeTrip, seedPlaces, type Actor } from "../helpers/scenario";

/**
 * docs/TESTING.md promises that these accounts behave in certain ways. This file loads the real
 * seed.sql into a database with every migration applied, then checks each promise against the real
 * matching engine and request rules, so the guide cannot quietly go out of date.
 */
const docs = (f: string) =>
  readFileSync(path.resolve(__dirname, "../../docs/test-accounts", f), "utf8");
const SEED = docs("seed.sql");
const CLEANUP = docs("cleanup.sql");
const PASSWORD = "Test-Carpool-2026!";
const DOMAIN = "carpool-test.seecs.edu.pk";

let tdb: TestDb;
beforeAll(async () => {
  tdb = await createTestDb();
  await tdb.prisma.department.createMany({ data: DEPARTMENTS, skipDuplicates: true });
  await seedPlaces(tdb);
}, 60_000);
afterAll(async () => {
  await tdb.close();
});
// Every test starts from a freshly seeded cast (which also proves cleanup and re-seed work).
beforeEach(async () => {
  await tdb.exec(CLEANUP);
  await tdb.exec(SEED);
});

const sid = (local: string) => `tst_${local}`;
const tid = (local: string, role: "offer" | "find") => `tst_${local}_${role}`;
async function actor(local: string): Promise<Actor> {
  const s = await tdb.prisma.student.findUniqueOrThrow({ where: { id: sid(local) } });
  return { id: s.id, mode: s.mode as Actor["mode"] };
}
/** The trip ids in a feed as "student:role" labels with their strength, so the table below reads like the guide. */
const label = (tripId: string) =>
  tripId.replace(/^tst_/, "").replace(/_(offer|find)$/, ":$1");
async function feedOf(local: string, role: "offer" | "find") {
  const f = await findMatchFeed(tdb.prisma, sid(local), tid(local, role));
  const show = (cards: typeof f.suggested) =>
    cards.map((c) => `${label(c.tripId)} ${c.strength}`).sort();
  return {
    suggested: show(f.suggested),
    others: show(f.others),
    all: [...f.suggested, ...f.others],
  };
}

describe("loading the test accounts", () => {
  it("adds the documented students and trips, and a second run changes nothing", async () => {
    const counts = async () => ({
      students: await tdb.prisma.student.count(),
      trips: await tdb.prisma.trip.count(),
      slots: await tdb.prisma.scheduleSlot.count(),
      places: await tdb.prisma.tripLocation.count(),
    });
    const first = await counts();
    expect(first.students).toBe(15);
    expect(first.trips).toBe(15);
    await tdb.exec(SEED);
    expect(await counts()).toEqual(first);
  });

  it("gives everyone the documented password and an address the app accepts", async () => {
    const all = await tdb.prisma.student.findMany();
    for (const s of all) {
      expect(s.email.endsWith(`@${DOMAIN}`)).toBe(true);
      expect(isAllowedEmailDomain(s.email)).toBe(true);
      expect(s.emailVerifiedAt).not.toBeNull();
      expect(await verifyPassword(PASSWORD, s.passwordHash!)).toBe(true);
    }
  });

  it("keeps the event dates in the future, counted from the day it is run", async () => {
    const events = await tdb.prisma.trip.findMany({ where: { tripType: "ONE_TIME" } });
    expect(events).toHaveLength(3);
    const days = events.map((t) =>
      Math.round((t.eventDate!.getTime() - Date.now()) / 86_400_000),
    );
    for (const d of days) expect(d).toBeGreaterThanOrEqual(20);
  });
});

describe("what each account sees on Matches (docs/TESTING.md, the table of accounts)", () => {
  const table: Record<string, { suggested: string[]; others: string[] }> = {
    "driver1:offer": {
      suggested: ["either1:find STRONG", "rider1:find STRONG"],
      others: ["rider6:find FAIR"],
    },
    "driver2:offer": {
      suggested: ["either1:find STRONG", "rider1:find STRONG"],
      others: ["rider6:find FAIR"],
    },
    "driver3:offer": { suggested: ["rider5:find STRONG"], others: [] },
    "either1:offer": { suggested: ["rider1:find STRONG"], others: ["rider6:find FAIR"] },
    "either1:find": {
      suggested: ["driver1:offer STRONG", "driver2:offer STRONG"],
      others: [],
    },
    "rider1:find": {
      suggested: ["driver1:offer STRONG", "driver2:offer STRONG", "either1:offer STRONG"],
      others: [],
    },
    "rider2:find": { suggested: [], others: [] },
    "rider3:find": { suggested: [], others: [] },
    "rider4:find": { suggested: [], others: [] },
    "rider5:find": { suggested: ["driver3:offer STRONG"], others: [] },
    "rider6:find": {
      suggested: [],
      others: ["driver1:offer FAIR", "driver2:offer FAIR", "either1:offer FAIR"],
    },
    "event1:offer": { suggested: ["event2:find STRONG"], others: [] },
    "event2:find": { suggested: ["event1:offer STRONG"], others: [] },
    "event3:find": { suggested: [], others: [] },
    "paused:find": { suggested: [], others: [] },
  };

  for (const [key, want] of Object.entries(table)) {
    it(`${key}`, async () => {
      const [local, role] = key.split(":") as [string, "offer" | "find"];
      const got = await feedOf(local, role);
      expect({ suggested: got.suggested, others: got.others }).toEqual({
        suggested: [...want.suggested].sort(),
        others: [...want.others].sort(),
      });
      // Best match first, and the "suggested" group is the 70+ group.
      const scores = got.all.map((c) => c.score);
      expect(scores).toEqual([...scores].sort((a, b) => b - a));
    });
  }

  it("the account that has not chosen what to do yet has no trips", async () => {
    const s = await tdb.prisma.student.findUniqueOrThrow({ where: { id: sid("new") } });
    expect(s.mode).toBeNull();
    expect(await tdb.prisma.trip.count({ where: { studentId: sid("new") } })).toBe(0);
  });
});

describe("why some accounts see nothing (so you know what to change to make a match appear)", () => {
  async function reason(provider: string, seeker: string) {
    const rows = await tdb.prisma.trip.findMany({
      where: { id: { in: [tid(provider, "offer"), tid(seeker, "find")] } },
      include: matchInclude,
    });
    const get = (id: string) => rows.find((r) => r.id === id)!;
    const a = toMatchTrip(get(tid(provider, "offer")) as never, new Date());
    const b = toMatchTrip(get(tid(seeker, "find")) as never, new Date());
    const r = matchTrips(a!, b!);
    return r.match ? "MATCH" : r.reason;
  }

  it.each([
    ["driver1", "rider2", "NO_COMPATIBLE_TIME"],
    ["driver1", "rider3", "LOCATION_TOO_FAR"],
    ["driver1", "rider4", "FARE_NO_OVERLAP"],
    ["driver1", "rider5", "GENDER"],
    ["driver1", "paused", "ACCOUNT_INACTIVE"],
    ["event1", "event3", "EVENT_DATE"],
    ["driver1", "event2", "TRIP_TYPE"],
    ["driver1", "rider1", "MATCH"],
    ["event1", "event2", "MATCH"],
  ])("%s with %s: %s", async (provider, seeker, expected) => {
    expect(await reason(provider, seeker)).toBe(expected);
  });
});

describe("the walkthroughs in the guide", () => {
  it("one request and one accept make a confirmed carpool that shows both names", async () => {
    const rider = await actor("rider1");
    const driver = await actor("driver1");
    const { matchId } = await requestMatch(
      tdb.prisma,
      rider,
      tid("rider1", "find"),
      tid("driver1", "offer"),
    );
    const [asked] = await listMyMatches(tdb.prisma, driver.id);
    expect(asked.other.revealed).toBe(false); // still anonymous
    expect(asked.awaitingYou).toBe(true);
    await respondToMatch(tdb.prisma, driver, matchId, "ACCEPT");
    const [mine] = await listMyMatches(tdb.prisma, rider.id);
    expect(mine.status).toBe("CONFIRMED");
    expect(mine.other).toMatchObject({
      revealed: true,
      profile: { name: "Aisha Driver", email: `driver1@${DOMAIN}` },
    });
  });

  it("the one-seat driver fills up: other requests show as full and the driver leaves the lists", async () => {
    const rider = await actor("rider1");
    const either = await actor("either1");
    const driver = await actor("driver2");
    const second = await requestMatch(
      tdb.prisma,
      either,
      tid("either1", "find"),
      tid("driver2", "offer"),
    );
    const first = await requestMatch(
      tdb.prisma,
      rider,
      tid("rider1", "find"),
      tid("driver2", "offer"),
    );
    await respondToMatch(tdb.prisma, driver, first.matchId, "ACCEPT");
    expect(
      (
        await tdb.prisma.trip.findUniqueOrThrow({
          where: { id: tid("driver2", "offer") },
        })
      ).seatsAvailable,
    ).toBe(0);

    const [stale] = (await listMyMatches(tdb.prisma, either.id)).filter(
      (i) => i.id === second.matchId,
    );
    expect(stale.unavailable).toBe("FULL");
    expect(stale.actions.cancel).toBe(true); // can still be withdrawn
    await expect(
      respondToMatch(tdb.prisma, driver, second.matchId, "ACCEPT"),
    ).rejects.toMatchObject({ status: 409, code: "FULL" });

    const seen = await feedOf("rider6", "find");
    expect([...seen.suggested, ...seen.others].join(" ")).not.toContain("driver2");
  });

  it("a rider is not confirmed with two drivers on the same days", async () => {
    const rider = await actor("rider1");
    const d1 = await actor("driver1");
    const d2 = await actor("driver2");
    const a = await requestMatch(
      tdb.prisma,
      rider,
      tid("rider1", "find"),
      tid("driver1", "offer"),
    );
    const b = await requestMatch(
      tdb.prisma,
      rider,
      tid("rider1", "find"),
      tid("driver2", "offer"),
    );
    await respondToMatch(tdb.prisma, d1, a.matchId, "ACCEPT");
    await expect(
      respondToMatch(tdb.prisma, d2, b.matchId, "ACCEPT"),
    ).rejects.toMatchObject({
      status: 409,
      code: "SEEKER_BOOKED",
    });
  });

  it("switching the Either account to offering withdraws its waiting rider requests only", async () => {
    const either = await actor("either1");
    await requestMatch(
      tdb.prisma,
      either,
      tid("either1", "find"),
      tid("driver1", "offer"),
    );
    expect(await getModeImpact(tdb.prisma, either.id)).toMatchObject({
      FIND: { trips: 1, open: 1, agreed: 0 },
      OFFER: { trips: 1, open: 0, agreed: 0 },
    });
    const done = await setMode(tdb.prisma, either.id, "OFFER");
    expect(done.withdrawn).toBe(1);
    // The rider side no longer finds anyone, and the offering side still does.
    const seeking = await findMatchFeed(tdb.prisma, either.id, tid("either1", "find"));
    expect(seeking.total).toBe(0);
    expect((await feedOf("either1", "offer")).suggested).toEqual(["rider1:find STRONG"]);
    // Going back to Either brings the rider side back, minus the driver whose request was withdrawn
    // (a withdrawn pair stays closed, as with any withdrawn request).
    await setMode(tdb.prisma, either.id, "EITHER");
    expect((await feedOf("either1", "find")).suggested).toEqual(["driver2:offer STRONG"]);
  });
});

describe("removing the test accounts", () => {
  it("deletes only the test accounts, with everything that belongs to them", async () => {
    const real = await makeStudent(tdb, "real.student@seecs.edu.pk", {
      name: "Real Person",
    });
    const realTrip = await makeTrip(tdb, real, {
      role: "FIND",
      direction: "BOTH",
      days: ["MON"],
    });
    await requestMatch(tdb.prisma, real, realTrip, tid("driver1", "offer"));
    expect(await tdb.prisma.match.count()).toBe(1);

    await tdb.exec(CLEANUP);
    expect(
      await tdb.prisma.student.count({ where: { email: { endsWith: `@${DOMAIN}` } } }),
    ).toBe(0);
    expect(await tdb.prisma.trip.count({ where: { id: { startsWith: "tst_" } } })).toBe(
      0,
    );
    expect(await tdb.prisma.match.count()).toBe(0); // the request to a test driver went too
    expect(await tdb.prisma.student.count()).toBe(1); // the real student is still here
    expect(await tdb.prisma.trip.count({ where: { id: realTrip } })).toBe(1);
    await tdb.exec(CLEANUP); // and running it again is harmless
  });
});
