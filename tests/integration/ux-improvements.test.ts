import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requestMatch, respondToMatch } from "@/lib/matching/requests";
import { listMyMatches } from "@/lib/matching/reveal";
import { getNavCounts, getRequestsStamp } from "@/lib/nav/counts";
import { markMatchesSeen } from "@/lib/profile/prefs-db";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { makeStudent, makeTrip, seedPlaces, type Actor } from "../helpers/scenario";

/**
 * The final UX pass, through the same code the pages and the API use: the menu's unread numbers,
 * the "something changed" stamp behind the Requests page's live banner, and the fare range that
 * appears only once both students accept.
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
const person = (mode: Actor["mode"], name = "Test Person") =>
  makeStudent(tdb, `ux${++n}.${Math.random()}@seecs.edu.pk`, { mode, name });
const counts = (a: Actor) => getNavCounts(tdb.prisma, a, NOW);

async function pair() {
  const driver = await person("OFFER", "Aisha Driver");
  const rider = await person("FIND", "Bushra Rider");
  const offer = await makeTrip(tdb, driver, { role: "OFFER", fare: [400, 500] });
  const find = await makeTrip(tdb, rider, { role: "FIND", fare: [350, 450] });
  return { driver, rider, offer, find };
}

describe("menu counts", () => {
  it("count a request only for the student who has to answer it", async () => {
    const { driver, rider, offer, find } = await pair();
    expect((await counts(driver)).requests).toBe(0);

    await requestMatch(tdb.prisma, rider, find, offer, undefined, NOW);
    expect((await counts(driver)).requests).toBe(1);
    expect((await counts(rider)).requests).toBe(0);
  });

  it("drop the request once it is answered", async () => {
    const { driver, rider, offer, find } = await pair();
    const { matchId } = await requestMatch(
      tdb.prisma,
      rider,
      find,
      offer,
      undefined,
      NOW,
    );
    await respondToMatch(tdb.prisma, driver, matchId, "DECLINE", undefined, NOW);
    expect((await counts(driver)).requests).toBe(0);
  });

  it("ignore requests that have expired", async () => {
    const { driver, rider, offer, find } = await pair();
    const old = new Date(NOW.getTime() - 8 * 24 * 60 * 60 * 1000);
    await requestMatch(tdb.prisma, rider, find, offer, undefined, old);
    expect((await counts(driver)).requests).toBe(0);
  });

  it("count new matches only after the first visit, and clear them when seen", async () => {
    const driver = await person("OFFER");
    await makeTrip(tdb, driver, { role: "OFFER" });
    // Nothing is "new" before the student has ever opened Matches.
    const rider1 = await person("FIND");
    await makeTrip(tdb, rider1, { role: "FIND" });
    expect((await counts(driver)).matches).toBe(0);

    await new Promise((r) => setTimeout(r, 5));
    await markMatchesSeen(tdb.prisma, driver.id, new Date());
    await new Promise((r) => setTimeout(r, 5));
    const rider2 = await person("FIND");
    await makeTrip(tdb, rider2, { role: "FIND" });
    expect((await counts(driver)).matches).toBe(1);

    await markMatchesSeen(tdb.prisma, driver.id, new Date(Date.now() + 1000));
    expect((await counts(driver)).matches).toBe(0);
  });

  it("are zero for a student who has not chosen what they are looking for", async () => {
    const fresh = await person("EITHER");
    expect(await getNavCounts(tdb.prisma, { id: fresh.id, mode: null }, NOW)).toEqual({
      requests: 0,
      matches: 0,
      requestsStamp: "0",
    });
  });
});

describe("requests stamp", () => {
  it("moves forward when the other student acts", async () => {
    const { driver, rider, offer, find } = await pair();
    const { matchId } = await requestMatch(
      tdb.prisma,
      rider,
      find,
      offer,
      undefined,
      NOW,
    );
    const before = await getRequestsStamp(tdb.prisma, rider.id);
    await new Promise((r) => setTimeout(r, 5));
    await respondToMatch(tdb.prisma, driver, matchId, "ACCEPT", undefined, NOW);
    const after = await getRequestsStamp(tdb.prisma, rider.id);
    expect(Number(after)).toBeGreaterThan(Number(before));
  });
});

describe("fare after both accept", () => {
  it("is hidden on the anonymous card and shown once both accept", async () => {
    const { driver, rider, offer, find } = await pair();
    const { matchId } = await requestMatch(
      tdb.prisma,
      rider,
      find,
      offer,
      undefined,
      NOW,
    );

    const [open] = await listMyMatches(tdb.prisma, driver.id, NOW);
    expect(open.other.revealed).toBe(false);
    expect(JSON.stringify(open)).not.toContain("350");

    await respondToMatch(tdb.prisma, driver, matchId, "ACCEPT", undefined, NOW);
    const [seenByDriver] = await listMyMatches(tdb.prisma, driver.id, NOW);
    const [seenByRider] = await listMyMatches(tdb.prisma, rider.id, NOW);
    if (!seenByDriver.other.revealed || !seenByRider.other.revealed)
      throw new Error("expected both sides revealed");
    expect(seenByDriver.other.profile.trip.fare).toEqual({ min: 350, max: 450 });
    expect(seenByRider.other.profile.trip.fare).toEqual({ min: 400, max: 500 });
  });
});
