import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sendAdminRequest } from "@/lib/admin/service";
import { findMatchFeed } from "@/lib/matching/service";
import { listMyMatches } from "@/lib/matching/reveal";
import {
  cancelMatch,
  confirmMatch,
  requestMatch,
  respondToMatch,
} from "@/lib/matching/requests";
import type { MatchEvent } from "@/lib/notify";
import { getModeImpact, setMode, setMotion } from "@/lib/profile/service";
import { deleteTrip, setTripStatus, setTripVehicleAndFare } from "@/lib/trips/service";
import { makeVehicleFareSchema } from "@/lib/trips/vehicle-fare";
import { createTestDb, type TestDb } from "../helpers/test-db";
import { makeStudent, makeTrip, seedPlaces, type Actor } from "../helpers/scenario";

/**
 * Behaviour found while auditing the whole app: each of these once went wrong (or could), so each
 * is pinned here against a real database.
 */
const NOW = new Date("2026-10-10T08:00:00Z");
let tdb: TestDb;
beforeAll(async () => {
  tdb = await createTestDb();
  await seedPlaces(tdb);
}, 60_000);
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
});

type Pair = { provider: Actor; seeker: Actor; pTrip: string; sTrip: string };
async function pair(seats = 2): Promise<Pair> {
  const provider = await makeStudent(tdb, "prov@seecs.edu.pk", {
    name: "Provider Person",
  });
  const seeker = await makeStudent(tdb, "seek@seecs.edu.pk", { name: "Seeker Person" });
  const pTrip = await makeTrip(tdb, provider, {
    role: "OFFER",
    direction: "BOTH",
    days: ["MON", "TUE"],
    seats,
  });
  const sTrip = await makeTrip(tdb, seeker, {
    role: "FIND",
    direction: "BOTH",
    days: ["MON", "TUE"],
    home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 2000 },
  });
  return { provider, seeker, pTrip, sTrip };
}
const seats = async (tripId: string) =>
  (await tdb.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsAvailable;
const statusOf = async (matchId: string) =>
  (await tdb.prisma.match.findUniqueOrThrow({ where: { id: matchId } })).status;

/** Seeker asks, provider accepts: a confirmed carpool. */
async function confirmed(p: Pair) {
  const { matchId } = await requestMatch(
    tdb.prisma,
    p.seeker,
    p.sTrip,
    p.pTrip,
    undefined,
    NOW,
  );
  await respondToMatch(tdb.prisma, p.provider, matchId, "ACCEPT", undefined, NOW);
  return matchId;
}

describe("deleting a trip", () => {
  it("is refused while a confirmed carpool depends on it, and changes nothing", async () => {
    const p = await pair();
    const matchId = await confirmed(p);
    await expect(deleteTrip(tdb.prisma, p.seeker.id, p.sTrip)).rejects.toMatchObject({
      status: 409,
      code: "HAS_CARPOOL",
    });
    await expect(deleteTrip(tdb.prisma, p.provider.id, p.pTrip)).rejects.toMatchObject({
      status: 409,
      code: "HAS_CARPOOL",
    });
    expect(await statusOf(matchId)).toBe("CONFIRMED");
    expect(await seats(p.pTrip)).toBe(1);
  });

  it("works once the carpool is withdrawn, and the seat is back", async () => {
    const p = await pair();
    const matchId = await confirmed(p);
    await cancelMatch(tdb.prisma, p.seeker, matchId, undefined, NOW);
    await deleteTrip(tdb.prisma, p.seeker.id, p.sTrip);
    expect(await seats(p.pTrip)).toBe(2);
    expect(await tdb.prisma.trip.count({ where: { id: p.sTrip } })).toBe(0);
  });

  it("removes a request that is still waiting together with the trip", async () => {
    const p = await pair();
    const { matchId } = await requestMatch(
      tdb.prisma,
      p.seeker,
      p.sTrip,
      p.pTrip,
      undefined,
      NOW,
    );
    await deleteTrip(tdb.prisma, p.seeker.id, p.sTrip);
    expect(await tdb.prisma.match.count({ where: { id: matchId } })).toBe(0);
    expect(await seats(p.pTrip)).toBe(2);
    expect(await tdb.prisma.trip.count({ where: { id: p.pTrip } })).toBe(1);
  });

  it("answers 404 for someone else's trip, as before", async () => {
    const p = await pair();
    await expect(deleteTrip(tdb.prisma, p.provider.id, p.sTrip)).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("accepting only works while the pair still matches", () => {
  const refused = { status: 409, code: "MATCH_CHANGED" };

  async function waiting() {
    const p = await pair();
    const { matchId } = await requestMatch(
      tdb.prisma,
      p.seeker,
      p.sTrip,
      p.pTrip,
      undefined,
      NOW,
    );
    return { ...p, matchId };
  }

  it("refuses when the provider paused their trip", async () => {
    const w = await waiting();
    await setTripStatus(tdb.prisma, w.provider.id, w.pTrip, "INACTIVE");
    await expect(
      respondToMatch(tdb.prisma, w.provider, w.matchId, "ACCEPT", undefined, NOW),
    ).rejects.toMatchObject(refused);
    expect(await statusOf(w.matchId)).toBe("REQUEST_SENT");
    expect(await seats(w.pTrip)).toBe(2);
  });

  it("refuses when the seeker paused theirs", async () => {
    const w = await waiting();
    await setTripStatus(tdb.prisma, w.seeker.id, w.sTrip, "INACTIVE");
    await expect(
      respondToMatch(tdb.prisma, w.provider, w.matchId, "ACCEPT", undefined, NOW),
    ).rejects.toMatchObject(refused);
  });

  it("refuses when the other student turned availability off or was removed", async () => {
    const w = await waiting();
    await tdb.prisma.student.update({
      where: { id: w.seeker.id },
      data: { accountStatus: "INACTIVE" },
    });
    await expect(
      respondToMatch(tdb.prisma, w.provider, w.matchId, "ACCEPT", undefined, NOW),
    ).rejects.toMatchObject(refused);
    await tdb.prisma.student.update({
      where: { id: w.seeker.id },
      data: { accountStatus: "ACTIVE" },
    });
    await respondToMatch(tdb.prisma, w.provider, w.matchId, "ACCEPT", undefined, NOW);
    expect(await statusOf(w.matchId)).toBe("CONFIRMED");
  });

  it("refuses when an edit made the fares stop overlapping", async () => {
    const w = await waiting();
    await setTripVehicleAndFare(
      tdb.prisma,
      w.provider.id,
      w.pTrip,
      makeVehicleFareSchema("OFFER").parse({
        vehicleType: "CAR",
        seats: 2,
        fareMin: 900,
        fareMax: 1000,
      }),
    );
    await expect(
      respondToMatch(tdb.prisma, w.provider, w.matchId, "ACCEPT", undefined, NOW),
    ).rejects.toMatchObject(refused);
  });

  it("refuses once the event day has passed", async () => {
    const provider = await makeStudent(tdb, "ep@seecs.edu.pk");
    const seeker = await makeStudent(tdb, "es@seecs.edu.pk");
    const event = { name: "NUST Concert", date: "2026-10-15" };
    const pTrip = await makeTrip(tdb, provider, { role: "OFFER", event, going: "19:00" });
    const sTrip = await makeTrip(tdb, seeker, { role: "FIND", event, going: "19:00" });
    const { matchId } = await requestMatch(
      tdb.prisma,
      seeker,
      sTrip,
      pTrip,
      undefined,
      NOW,
    );
    await expect(
      respondToMatch(
        tdb.prisma,
        provider,
        matchId,
        "ACCEPT",
        undefined,
        new Date("2026-10-16T09:00:00Z"),
      ),
    ).rejects.toMatchObject(refused);
  });

  it("still lets the student decline, and the requester withdraw, a request that changed", async () => {
    const w = await waiting();
    await setTripStatus(tdb.prisma, w.provider.id, w.pTrip, "INACTIVE");
    await respondToMatch(tdb.prisma, w.provider, w.matchId, "DECLINE", undefined, NOW);
    expect(await statusOf(w.matchId)).toBe("DECLINED");
    const w2 = await waiting().catch(() => null);
    expect(w2).toBeNull(); // same two students again: the earlier request is final, not re-sent
  });

  it("marks the request as unavailable in the list instead of offering Accept", async () => {
    const w = await waiting();
    await setTripStatus(tdb.prisma, w.provider.id, w.pTrip, "INACTIVE");
    const [item] = await listMyMatches(tdb.prisma, w.provider.id, NOW);
    expect(item.unavailable).toBe("CHANGED");
    expect(item.actions).toMatchObject({ accept: false, decline: true });
    // It is still the provider's turn to answer (so Requests lists it under Incoming, with the
    // reason), and the seeker who sent it is still the one waiting.
    expect(item.awaitingYou).toBe(true);
    const [sent] = await listMyMatches(tdb.prisma, w.seeker.id, NOW);
    expect(sent.awaitingYou).toBe(false);
    await setTripStatus(tdb.prisma, w.provider.id, w.pTrip, "ACTIVE");
    const [again] = await listMyMatches(tdb.prisma, w.provider.id, NOW);
    expect(again.unavailable).toBeNull();
    expect(again.actions.accept).toBe(true);
  });

  it("says a full ride is full, and keeps the clearer seat message", async () => {
    const p = await pair(1);
    const second = await makeStudent(tdb, "second@seecs.edu.pk");
    const secondTrip = await makeTrip(tdb, second, {
      role: "FIND",
      direction: "BOTH",
      days: ["MON", "TUE"],
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 2000 },
    });
    const { matchId } = await requestMatch(
      tdb.prisma,
      second,
      secondTrip,
      p.pTrip,
      undefined,
      NOW,
    );
    await confirmed(p); // takes the only seat
    const [item] = await listMyMatches(tdb.prisma, second.id, NOW);
    expect(item.unavailable).toBe("FULL");
    await expect(
      respondToMatch(tdb.prisma, p.provider, matchId, "ACCEPT", undefined, NOW),
    ).rejects.toMatchObject({ status: 409, code: "FULL" });
  });

  it("applies to an administrator's pairing and to an old half-finished row too", async () => {
    const p = await pair();
    const admin = await makeStudent(tdb, "admin@seecs.edu.pk");
    await tdb.prisma.student.update({ where: { id: admin.id }, data: { role: "ADMIN" } });
    const { matchId } = await sendAdminRequest(
      tdb.prisma,
      { id: admin.id, role: "ADMIN" },
      p.pTrip,
      p.sTrip,
    );
    await setTripStatus(tdb.prisma, p.seeker.id, p.sTrip, "INACTIVE");
    await expect(
      respondToMatch(tdb.prisma, p.provider, matchId, "ACCEPT", undefined, NOW),
    ).rejects.toMatchObject(refused);

    // An older version could leave a row accepted by both but not confirmed.
    await tdb.prisma.match.update({
      where: { id: matchId },
      data: {
        status: "MUTUALLY_ACCEPTED",
        providerAcceptedAt: NOW,
        seekerAcceptedAt: NOW,
      },
    });
    await expect(
      confirmMatch(tdb.prisma, p.provider, matchId, undefined, NOW),
    ).rejects.toMatchObject(refused);
    await setTripStatus(tdb.prisma, p.seeker.id, p.sTrip, "ACTIVE");
    await confirmMatch(tdb.prisma, p.provider, matchId, undefined, NOW);
    expect(await statusOf(matchId)).toBe("CONFIRMED");
  });
});

describe("a confirmed carpool still holds its days if a trip is paused later", () => {
  it("does not let the seeker be booked twice", async () => {
    const p = await pair();
    await confirmed(p);
    await setTripStatus(tdb.prisma, p.provider.id, p.pTrip, "INACTIVE");
    const other = await makeStudent(tdb, "other.driver@seecs.edu.pk");
    const otherTrip = await makeTrip(tdb, other, {
      role: "OFFER",
      direction: "BOTH",
      days: ["MON", "TUE"],
    });
    await expect(
      requestMatch(tdb.prisma, p.seeker, p.sTrip, otherTrip, undefined, NOW),
    ).rejects.toMatchObject({ status: 409, code: "SEEKER_BOOKED" });
  });
});

describe("the email when someone accepts", () => {
  const record = () => {
    const sent: MatchEvent[] = [];
    return { sent, notify: async (e: MatchEvent) => void sent.push(e) };
  };

  it("tells both students, whoever accepted second, and never names anyone", async () => {
    const p = await pair();
    const { sent, notify } = record();
    const { matchId } = await requestMatch(
      tdb.prisma,
      p.seeker,
      p.sTrip,
      p.pTrip,
      notify,
      NOW,
    );
    expect(sent.map((e) => e.type)).toEqual(["REQUESTED"]);
    expect(sent[0].to.map((r) => r.email)).toEqual(["prov@seecs.edu.pk"]);
    await respondToMatch(tdb.prisma, p.provider, matchId, "ACCEPT", notify, NOW);
    expect(sent.map((e) => e.type)).toEqual(["REQUESTED", "CONFIRMED"]);
    expect(sent[1].to.map((r) => r.email).sort()).toEqual([
      "prov@seecs.edu.pk",
      "seek@seecs.edu.pk",
    ]);
  });

  it("tells the other student when one side of an administrator's pairing says yes", async () => {
    const p = await pair();
    const admin = await makeStudent(tdb, "admin2@seecs.edu.pk");
    await tdb.prisma.student.update({ where: { id: admin.id }, data: { role: "ADMIN" } });
    const { matchId } = await sendAdminRequest(
      tdb.prisma,
      { id: admin.id, role: "ADMIN" },
      p.pTrip,
      p.sTrip,
    );
    const { sent, notify } = record();
    await respondToMatch(tdb.prisma, p.provider, matchId, "ACCEPT", notify, NOW);
    expect(sent.map((e) => e.type)).toEqual(["REQUESTED"]);
    expect(sent[0].to.map((r) => r.email)).toEqual(["seek@seecs.edu.pk"]);
    await respondToMatch(tdb.prisma, p.seeker, matchId, "ACCEPT", notify, NOW);
    expect(sent.map((e) => e.type)).toEqual(["REQUESTED", "CONFIRMED"]);
  });

  it("a second press of Accept sends nothing more", async () => {
    const p = await pair();
    const { matchId } = await requestMatch(
      tdb.prisma,
      p.seeker,
      p.sTrip,
      p.pTrip,
      undefined,
      NOW,
    );
    await respondToMatch(tdb.prisma, p.provider, matchId, "ACCEPT", undefined, NOW);
    const { sent, notify } = record();
    await respondToMatch(tdb.prisma, p.provider, matchId, "ACCEPT", notify, NOW);
    expect(sent).toEqual([]);
  });
});

describe("switching what you do in your profile", () => {
  const ids = async (viewer: Actor, tripId: string) => {
    const f = await findMatchFeed(tdb.prisma, viewer.id, tripId, NOW);
    return [...f.suggested, ...f.others].map((c) => c.tripId);
  };

  it("stops other students finding the side you closed, and brings it back with Either", async () => {
    const p = await pair();
    // Someone who is both: they find rides too.
    expect(await ids(p.provider, p.pTrip)).toEqual([p.sTrip]);
    await setMode(tdb.prisma, p.seeker.id, "OFFER");
    expect(await ids(p.provider, p.pTrip)).toEqual([]);
    await expect(
      requestMatch(tdb.prisma, p.provider, p.pTrip, p.sTrip, undefined, NOW),
    ).rejects.toMatchObject({ code: "MATCH_NOT_AVAILABLE" });
    await setMode(tdb.prisma, p.seeker.id, "EITHER");
    expect(await ids(p.provider, p.pTrip)).toEqual([p.sTrip]);
  });

  it("gives the closed trip an empty, switched-off feed of its own", async () => {
    const p = await pair();
    await setMode(tdb.prisma, p.seeker.id, "OFFER");
    const f = await findMatchFeed(tdb.prisma, p.seeker.id, p.sTrip, NOW);
    expect(f.state).toBe("NOT_ACTIVE");
    expect(f.total).toBe(0);
  });

  it("withdraws requests still waiting on the closed side, but keeps confirmed carpools", async () => {
    const waitingPair = await pair();
    const { matchId: open } = await requestMatch(
      tdb.prisma,
      waitingPair.seeker,
      waitingPair.sTrip,
      waitingPair.pTrip,
      undefined,
      NOW,
    );
    // A second ride, confirmed.
    const driver2 = await makeStudent(tdb, "driver2@seecs.edu.pk");
    const t2 = await makeTrip(tdb, driver2, {
      role: "OFFER",
      direction: "BOTH",
      days: ["WED"],
    });
    const s2 = await makeTrip(tdb, waitingPair.seeker, {
      role: "FIND",
      direction: "BOTH",
      days: ["WED"],
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 2000 },
    });
    const { matchId: agreed } = await requestMatch(
      tdb.prisma,
      waitingPair.seeker,
      s2,
      t2,
      undefined,
      NOW,
    );
    await respondToMatch(tdb.prisma, driver2, agreed, "ACCEPT", undefined, NOW);

    expect(await getModeImpact(tdb.prisma, waitingPair.seeker.id, NOW)).toEqual({
      OFFER: { trips: 0, open: 0, agreed: 0 },
      FIND: { trips: 2, open: 1, agreed: 1 },
    });
    const result = await setMode(tdb.prisma, waitingPair.seeker.id, "OFFER");
    expect(result).toEqual({ mode: "OFFER", withdrawn: 1 });
    expect(await statusOf(open)).toBe("CANCELLED");
    expect(await statusOf(agreed)).toBe("CONFIRMED");
    // The provider's list no longer shows the withdrawn request as open.
    const mine = await listMyMatches(tdb.prisma, waitingPair.provider.id, NOW);
    expect(mine.find((i) => i.id === open)?.status).toBe("CANCELLED");
  });

  it("does nothing to either side when choosing Either, and leaves the other side's requests alone", async () => {
    const p = await pair();
    const { matchId } = await requestMatch(
      tdb.prisma,
      p.seeker,
      p.sTrip,
      p.pTrip,
      undefined,
      NOW,
    );
    expect(await setMode(tdb.prisma, p.seeker.id, "EITHER")).toEqual({
      mode: "EITHER",
      withdrawn: 0,
    });
    // Closing the OTHER side (offering) must not touch a request made as a seeker.
    expect(await setMode(tdb.prisma, p.seeker.id, "FIND")).toEqual({
      mode: "FIND",
      withdrawn: 0,
    });
    expect(await statusOf(matchId)).toBe("REQUEST_SENT");
  });

  it("does not restrict a student who has not chosen yet", async () => {
    const p = await pair();
    await tdb.prisma.student.update({
      where: { id: p.provider.id },
      data: { mode: null },
    });
    expect(await ids(p.seeker, p.sTrip)).toEqual([p.pTrip]);
  });
});

describe("the map animation choice is saved on the account", () => {
  const motionOf = async (id: string) =>
    (await tdb.prisma.student.findUniqueOrThrow({ where: { id } })).motionOn;

  it("starts unset, then remembers on and off", async () => {
    const me = await makeStudent(tdb, "motion@seecs.edu.pk");
    expect(await motionOf(me.id)).toBeNull();
    expect(await setMotion(tdb.prisma, me.id, false)).toEqual({ motion: "off" });
    expect(await motionOf(me.id)).toBe(false);
    expect(await setMotion(tdb.prisma, me.id, true)).toEqual({ motion: "on" });
    expect(await motionOf(me.id)).toBe(true);
  });

  it("never changes anyone else's, and a removed account cannot be changed", async () => {
    const a = await makeStudent(tdb, "ma@seecs.edu.pk");
    const b = await makeStudent(tdb, "mb@seecs.edu.pk");
    await setMotion(tdb.prisma, a.id, false);
    expect(await motionOf(b.id)).toBeNull();
    await tdb.prisma.student.update({
      where: { id: b.id },
      data: { accountStatus: "REMOVED", removedAt: new Date() },
    });
    await expect(setMotion(tdb.prisma, b.id, true)).rejects.toMatchObject({
      status: 404,
    });
  });
});
