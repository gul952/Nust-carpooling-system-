import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { findMatchFeed } from "@/lib/matching/service";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { makeStudent, makeTrip, seedPlaces, type Actor } from "../helpers/scenario";

/**
 * Matching rules, one scenario each, run against a real database through the same code the pages
 * use (`findMatchFeed`). Unit tests already pin the engine's numbers; these prove the whole chain
 * (database rows, SQL narrowing, adapter, engine, card) behaves the way the plan says.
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

const feed = (actor: Actor, tripId: string) =>
  findMatchFeed(tdb.prisma, actor.id, tripId, NOW);
const idsOf = async (actor: Actor, tripId: string) => {
  const f = await feed(actor, tripId);
  return [...f.suggested, ...f.others].map((c) => c.tripId);
};
const cardOf = async (actor: Actor, tripId: string, otherTripId: string) => {
  const f = await feed(actor, tripId);
  return [...f.suggested, ...f.others].find((c) => c.tripId === otherTripId);
};

/** A provider and a seeker that match well; the tests change one thing at a time. */
async function pair(
  provider: Parameters<typeof makeTrip>[2] = { role: "OFFER" },
  seeker: Parameters<typeof makeTrip>[2] = { role: "FIND" },
  who: { providerGender?: string; seekerGender?: string } = {},
) {
  const p = await makeStudent(tdb, `p${Math.random()}@seecs.edu.pk`, {
    gender: who.providerGender ?? "FEMALE",
  });
  const s = await makeStudent(tdb, `s${Math.random()}@seecs.edu.pk`, {
    gender: who.seekerGender ?? "FEMALE",
  });
  const pt = await makeTrip(tdb, p, { ...provider, role: "OFFER" });
  const st = await makeTrip(tdb, s, {
    home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 2000 },
    ...seeker,
    role: "FIND",
  });
  return { p, s, pt, st };
}

describe("a compatible pair", () => {
  it("is found from both sides with the same percentage", async () => {
    const { p, s, pt, st } = await pair();
    const fromSeeker = await cardOf(s, st, pt);
    const fromProvider = await cardOf(p, pt, st);
    expect(fromSeeker).toBeDefined();
    expect(fromProvider).toBeDefined();
    expect(fromSeeker!.score).toBe(fromProvider!.score);
    expect(fromSeeker!.score).toBeGreaterThanOrEqual(80);
  });

  it("never lists a student against themselves, even with an Either account", async () => {
    const me = await makeStudent(tdb, "either@seecs.edu.pk");
    const offer = await makeTrip(tdb, me, { role: "OFFER" });
    const find = await makeTrip(tdb, me, { role: "FIND" });
    expect(await idsOf(me, offer)).toEqual([]);
    expect(await idsOf(me, find)).toEqual([]);
  });
});

describe("gender is a hard rule, never a score", () => {
  it("hides a male seeker from a female provider, both ways", async () => {
    const { p, s, pt, st } = await pair(
      { role: "OFFER" },
      { role: "FIND" },
      {
        seekerGender: "MALE",
      },
    );
    expect(await idsOf(s, st)).toEqual([]);
    expect(await idsOf(p, pt)).toEqual([]);
  });

  it("matches two men exactly as it matches two women", async () => {
    const women = await pair();
    const men = await pair(
      { role: "OFFER" },
      { role: "FIND" },
      {
        providerGender: "MALE",
        seekerGender: "MALE",
      },
    );
    const w = await cardOf(women.s, women.st, women.pt);
    const m = await cardOf(men.s, men.st, men.pt);
    expect(w!.score).toBe(m!.score);
  });
});

describe("seats", () => {
  it("a full ride is not suggested", async () => {
    const { s, pt, st } = await pair();
    await tdb.prisma.trip.update({ where: { id: pt }, data: { seatsAvailable: 0 } });
    expect(await idsOf(s, st)).toEqual([]);
  });
});

describe("fares (private, must overlap)", () => {
  it("rejects ranges that are further apart than the tolerance (Rs 50)", async () => {
    const { s, st } = await pair(
      { role: "OFFER", fare: [400, 500] },
      { role: "FIND", fare: [551, 600] },
    );
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("accepts ranges that only touch", async () => {
    const { s, pt, st } = await pair(
      { role: "OFFER", fare: [400, 500] },
      { role: "FIND", fare: [500, 600] },
    );
    expect(await idsOf(s, st)).toEqual([pt]);
  });
});

describe("directions", () => {
  it("rejects a morning-only provider for an evening-only seeker", async () => {
    const { s, st } = await pair(
      { role: "OFFER", direction: "TO_NUST" },
      { role: "FIND", direction: "FROM_NUST" },
    );
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("accepts a both-ways provider for a morning-only seeker", async () => {
    const { s, pt, st } = await pair(
      { role: "OFFER", direction: "BOTH" },
      { role: "FIND", direction: "TO_NUST" },
    );
    expect(await idsOf(s, st)).toEqual([pt]);
  });

  it("scores a provider covering both directions above one covering a single direction", async () => {
    const seekerOwner = await makeStudent(tdb, "seek@seecs.edu.pk");
    const both = await makeStudent(tdb, "both@seecs.edu.pk");
    const one = await makeStudent(tdb, "one@seecs.edu.pk");
    const st = await makeTrip(tdb, seekerOwner, {
      role: "FIND",
      direction: "BOTH",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 2000 },
    });
    const bothTrip = await makeTrip(tdb, both, { role: "OFFER", direction: "BOTH" });
    const oneTrip = await makeTrip(tdb, one, { role: "OFFER", direction: "TO_NUST" });
    const a = await cardOf(seekerOwner, st, bothTrip);
    const b = await cardOf(seekerOwner, st, oneTrip);
    expect(a!.score).toBeGreaterThan(b!.score);
    const f = await feed(seekerOwner, st);
    const order = [...f.suggested, ...f.others].map((c) => c.tripId);
    expect(order.indexOf(bothTrip)).toBeLessThan(order.indexOf(oneTrip));
  });
});

describe("days", () => {
  it("rejects when no day is shared", async () => {
    const { s, st } = await pair(
      { role: "OFFER", days: ["MON", "TUE", "WED", "THU", "FRI"] },
      { role: "FIND", days: ["SAT"] },
    );
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("matches on the shared days only and says which", async () => {
    const { s, pt, st } = await pair(
      { role: "OFFER", days: ["MON", "TUE", "WED"] },
      { role: "FIND", days: ["MON", "SAT"] },
    );
    const card = await cardOf(s, st, pt);
    expect(card).toBeDefined();
    expect(card!.compatibleDays).toEqual(["MON"]);
  });
});

describe("time flexibility (the larger of the two covers the gap)", () => {
  it("accepts a gap exactly equal to the flexibility", async () => {
    const { s, pt, st } = await pair(
      { role: "OFFER", going: "08:00", flex: 20 },
      { role: "FIND", going: "08:20", flex: 20 },
    );
    expect(await idsOf(s, st)).toEqual([pt]);
  });

  it("rejects a gap one minute beyond it", async () => {
    const { s, st } = await pair(
      { role: "OFFER", going: "08:00", flex: 20 },
      { role: "FIND", going: "08:21", flex: 20 },
    );
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("lets one flexible student bridge the gap for an exact-time one", async () => {
    const { s, pt, st } = await pair(
      { role: "OFFER", going: "08:00", flex: 0 },
      { role: "FIND", going: "08:25", flex: 30 },
    );
    expect(await idsOf(s, st)).toEqual([pt]);
  });

  it('treats "as much as possible" as covering any gap', async () => {
    const { s, pt, st } = await pair(
      { role: "OFFER", going: "07:00", flex: 0 },
      { role: "FIND", going: "11:00", flex: "ANY" },
    );
    expect(await idsOf(s, st)).toEqual([pt]);
  });

  it("scores exact times above merely-covered times", async () => {
    const exact = await pair(
      { role: "OFFER", going: "08:00" },
      { role: "FIND", going: "08:00" },
    );
    const off = await pair(
      { role: "OFFER", going: "08:00" },
      { role: "FIND", going: "08:20" },
    );
    const a = await cardOf(exact.s, exact.st, exact.pt);
    const b = await cardOf(off.s, off.st, off.pt);
    expect(a!.score).toBeGreaterThan(b!.score);
  });
});

describe("distance (sectors are measured from their centre)", () => {
  it('"only this sector" never reaches a different sector', async () => {
    const { s, st } = await pair(
      { role: "OFFER", home: { regions: ["SECTOR_G-13/1"], regionMode: "EXACT" } },
      { role: "FIND", home: { regions: ["SECTOR_G-13/2"], regionMode: "EXACT" } },
    );
    expect(await idsOf(s, st)).toEqual([]);
  });

  it('matches the same sector when both chose "only this sector"', async () => {
    const { s, pt, st } = await pair(
      { role: "OFFER", home: { regions: ["SECTOR_G-13/1"], regionMode: "EXACT" } },
      { role: "FIND", home: { regions: ["SECTOR_G-13/1"], regionMode: "EXACT" } },
    );
    expect(await idsOf(s, st)).toEqual([pt]);
  });

  it("rejects sectors about 6 km apart when both reach only 2 km", async () => {
    const { s, st } = await pair(
      { role: "OFFER" },
      {
        role: "FIND",
        home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_F-10/1" }, radius: 2000 },
      },
    );
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("accepts the same 6 km when one student reaches 10 km", async () => {
    const { s, pt, st } = await pair(
      {
        role: "OFFER",
        home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 10000 },
      },
      {
        role: "FIND",
        home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_F-10/1" }, radius: 2000 },
      },
    );
    expect(await idsOf(s, st)).toEqual([pt]);
  });

  it("scores a nearer provider above a farther one", async () => {
    const seeker = await makeStudent(tdb, "near-far@seecs.edu.pk");
    const nearOwner = await makeStudent(tdb, "near@seecs.edu.pk");
    const farOwner = await makeStudent(tdb, "far@seecs.edu.pk");
    const st = await makeTrip(tdb, seeker, {
      role: "FIND",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 10000 },
    });
    const near = await makeTrip(tdb, nearOwner, {
      role: "OFFER",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 10000 },
    });
    const far = await makeTrip(tdb, farOwner, {
      role: "OFFER",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_F-10/1" }, radius: 10000 },
    });
    const a = await cardOf(seeker, st, near);
    const b = await cardOf(seeker, st, far);
    expect(a!.score).toBeGreaterThan(b!.score);
  });
});

describe("who can be matched at all", () => {
  it("skips drafts and paused trips", async () => {
    const { s, pt, st } = await pair();
    await tdb.prisma.trip.update({ where: { id: pt }, data: { status: "INACTIVE" } });
    expect(await idsOf(s, st)).toEqual([]);
    const draft = await makeStudent(tdb, "draft@seecs.edu.pk");
    await makeTrip(tdb, draft, { role: "OFFER", activate: false });
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("skips students who switched availability off, were removed, or never verified", async () => {
    const { p, s, st } = await pair();
    await tdb.prisma.student.update({
      where: { id: p.id },
      data: { accountStatus: "INACTIVE" },
    });
    expect(await idsOf(s, st)).toEqual([]);
    await tdb.prisma.student.update({
      where: { id: p.id },
      data: { accountStatus: "REMOVED", removedAt: new Date() },
    });
    expect(await idsOf(s, st)).toEqual([]);
    await tdb.prisma.student.update({
      where: { id: p.id },
      data: { accountStatus: "ACTIVE", removedAt: null, emailVerifiedAt: null },
    });
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("gives a paused subject an empty NOT_ACTIVE feed", async () => {
    const { s, st } = await pair();
    await tdb.prisma.trip.update({ where: { id: st }, data: { status: "INACTIVE" } });
    const f = await feed(s, st);
    expect(f.state).toBe("NOT_ACTIVE");
    expect(f.total).toBe(0);
  });

  it("hides a student who is not available from their own feed too", async () => {
    const { s, st } = await pair();
    await tdb.prisma.student.update({
      where: { id: s.id },
      data: { accountStatus: "INACTIVE" },
    });
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("returns 404 for someone else's trip", async () => {
    const { p, st } = await pair();
    await expect(feed(p, st)).rejects.toMatchObject({ status: 404 });
  });
});

describe("one-time events", () => {
  const event = (name: string, date: string) => ({ name, date });

  it("matches only on the same date", async () => {
    const same = await pair(
      { role: "OFFER", event: event("NUST Concert", "2026-10-15"), going: "19:00" },
      { role: "FIND", event: event("NUST Concert", "2026-10-15"), going: "19:10" },
    );
    expect(await idsOf(same.s, same.st)).toEqual([same.pt]);
    const other = await pair(
      { role: "OFFER", event: event("NUST Concert", "2026-10-15"), going: "19:00" },
      { role: "FIND", event: event("NUST Concert", "2026-10-16"), going: "19:00" },
    );
    expect(await idsOf(other.s, other.st)).toEqual([]);
  });

  it("never mixes a regular commute with an event", async () => {
    const { s, st } = await pair(
      { role: "OFFER" },
      { role: "FIND", event: event("NUST Concert", "2026-10-15") },
    );
    expect(await idsOf(s, st)).toEqual([]);
  });

  it("adds a bonus for the same event but does not reject a different name", async () => {
    const same = await pair(
      { role: "OFFER", event: event("NUST Concert", "2026-10-15"), going: "19:00" },
      { role: "FIND", event: event("NUST Concert", "2026-10-15"), going: "19:15" },
    );
    const different = await pair(
      { role: "OFFER", event: event("NUST Concert", "2026-10-15"), going: "19:00" },
      { role: "FIND", event: event("Dinner at F-7", "2026-10-15"), going: "19:15" },
    );
    const a = await cardOf(same.s, same.st, same.pt);
    const b = await cardOf(different.s, different.st, different.pt);
    expect(b).toBeDefined();
    expect(a!.score).toBe(b!.score + 5);
  });

  it("stops matching once the event day is over (Pakistan time)", async () => {
    const { s, pt, st } = await pair(
      { role: "OFFER", event: event("NUST Concert", "2026-10-15"), going: "19:00" },
      { role: "FIND", event: event("NUST Concert", "2026-10-15"), going: "19:00" },
    );
    // 18:59 UTC on the 15th is 23:59 in Pakistan: still the event day.
    const lastMinute = await findMatchFeed(
      tdb.prisma,
      s.id,
      st,
      new Date("2026-10-15T18:59:00Z"),
    );
    expect(lastMinute.suggested.map((c) => c.tripId)).toEqual([pt]);
    // 19:00 UTC is midnight in Pakistan: the next day.
    const after = await findMatchFeed(
      tdb.prisma,
      s.id,
      st,
      new Date("2026-10-15T19:00:00Z"),
    );
    expect(after.state).toBe("ENDED");
    expect(after.total).toBe(0);
  });
});

describe("vehicle is only a soft factor", () => {
  it("a motorbike for a seeker who wants a car lowers the score but still matches", async () => {
    const car = await pair(
      { role: "OFFER", vehicle: { vehicleType: "CAR" } },
      { role: "FIND", vehicle: { vehiclePreference: "CAR" } },
    );
    const bike = await pair(
      { role: "OFFER", vehicle: { vehicleType: "MOTORBIKE", seats: 1 } },
      { role: "FIND", vehicle: { vehiclePreference: "CAR" } },
    );
    const a = await cardOf(car.s, car.st, car.pt);
    const b = await cardOf(bike.s, bike.st, bike.pt);
    expect(b).toBeDefined();
    expect(b!.score).toBeLessThan(a!.score);
  });
});

describe("what a card may show", () => {
  it("contains no name, email, fare, coordinate or custom place name", async () => {
    const owner = await makeStudent(tdb, "secret.person@seecs.edu.pk", {
      name: "Zubaida Hashmi",
    });
    const seeker = await makeStudent(tdb, "other@seecs.edu.pk");
    const pt = await makeTrip(tdb, owner, {
      role: "OFFER",
      fare: [431, 497],
      home: {
        anchor: {
          kind: "CUSTOM",
          lat: 33.65421,
          lng: 72.95873,
          label: "Behind Sitara Market lane 77",
        },
        radius: 2000,
      },
    });
    const st = await makeTrip(tdb, seeker, {
      role: "FIND",
      fare: [420, 480],
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 2000 },
    });
    const f = await feed(seeker, st);
    const json = JSON.stringify(f);
    expect(json).toContain(pt);
    for (const secret of [
      "Zubaida",
      "Hashmi",
      "secret.person",
      "431",
      "497",
      "33.65421",
      "72.95873",
      "Sitara",
    ])
      expect(json).not.toContain(secret);
  });
});
