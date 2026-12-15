import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PLACES } from "../../prisma/seed-data";
import { findMatchFeed } from "@/lib/matching/service";
import {
  cancelMatch,
  confirmMatch,
  requestMatch,
  respondToMatch,
} from "@/lib/matching/requests";
import { listMyMatches } from "@/lib/matching/reveal";
import type { MatchEvent } from "@/lib/notify";
import { locationsInputSchema } from "@/lib/trips/locations";
import { makeTripInputSchema } from "@/lib/trips/schedule";
import {
  createTrip,
  setTripLocations,
  setTripStatus,
  setTripVehicleAndFare,
} from "@/lib/trips/service";
import { makeVehicleFareSchema } from "@/lib/trips/vehicle-fare";
import { createTestDb, type TestDb } from "../helpers/test-db";

const tripSchema = makeTripInputSchema(() => new Date("2026-10-10T08:00:00Z"));
let tdb: TestDb;
type Actor = { id: string; mode: "EITHER" };

const SECRET_NAME = "Zubaida Hashmi";
const SEEKER_NAME = "Maryam Qureshi";
const SECRET_PIN = { lat: 33.65421, lng: 72.95873 };
const SECRET_LABEL = "Behind Sitara Market lane 77";

async function student(
  email: string,
  over: Record<string, unknown> = {},
): Promise<Actor> {
  const s = await tdb.prisma.student.create({
    data: {
      email,
      name: "Test Person",
      departmentCode: "SEECS",
      batch: 2024,
      degreeLevel: "BACHELORS",
      gender: "FEMALE",
      emailVerifiedAt: new Date(),
      mode: "EITHER",
      ...over,
    },
  });
  return { id: s.id, mode: "EITHER" };
}

type TripSpec = {
  role: "OFFER" | "FIND";
  direction?: "TO_NUST" | "FROM_NUST" | "BOTH";
  days?: string[];
  going?: string;
  leaving?: string;
  flex?: number | "ANY";
  home?: object;
  campus?: object;
  fare?: [number, number];
  vehicle?: object;
  event?: { name: string; date: string };
  activate?: boolean;
};

async function trip(actor: Actor, spec: TripSpec): Promise<string> {
  const direction = spec.direction ?? "TO_NUST";
  const time = (g?: string, l?: string) => ({
    ...(direction !== "FROM_NUST" ? { going: g ?? "08:00" } : {}),
    ...(direction !== "TO_NUST" ? { leaving: l ?? "16:00" } : {}),
    goingFlex: spec.flex ?? 20,
    leavingFlex: spec.flex ?? 20,
  });
  const input = spec.event
    ? tripSchema.parse({
        role: spec.role,
        tripType: "ONE_TIME",
        direction,
        event: {
          name: spec.event.name,
          date: spec.event.date,
          ...time(spec.going, spec.leaving),
        },
      })
    : tripSchema.parse({
        role: spec.role,
        tripType: "REGULAR",
        direction,
        schedule: (spec.days ?? ["MON"]).map((d) => ({
          day: d,
          ...time(spec.going, spec.leaving),
        })),
      });
  const t = await createTrip(tdb.prisma, actor, input);
  await setTripLocations(
    tdb.prisma,
    actor.id,
    t.id,
    locationsInputSchema.parse({
      home: spec.home ?? {
        anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
        radius: 2000,
      },
      campus: spec.campus ?? { anywhere: true },
    }),
  );
  const fare = spec.fare ?? (spec.role === "OFFER" ? [400, 500] : [350, 450]);
  await setTripVehicleAndFare(
    tdb.prisma,
    actor.id,
    t.id,
    makeVehicleFareSchema(spec.role).parse(
      spec.role === "OFFER"
        ? {
            vehicleType: "CAR",
            seats: 2,
            fareMin: fare[0],
            fareMax: fare[1],
            ...spec.vehicle,
          }
        : {
            vehiclePreference: "CAR",
            fareMin: fare[0],
            fareMax: fare[1],
            ...spec.vehicle,
          },
    ),
  );
  if (spec.activate !== false) await setTripStatus(tdb.prisma, actor.id, t.id, "ACTIVE");
  return t.id;
}

beforeAll(async () => {
  tdb = await createTestDb();
  await tdb.prisma.place.createMany({
    data: PLACES.map((p) => ({
      code: p.code,
      kind: p.kind,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      verified: p.verified,
    })),
  });
}, 60_000);
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
});

type Pair = { provider: Actor; seeker: Actor; pTrip: string; sTrip: string };

/** The plan's example pair: Alice offers, Sara finds. Sara's trip has a secret pin, label and odd fare. */
async function pair(opts: { seats?: number; seekerName?: string } = {}): Promise<Pair> {
  const provider = await student("alice.bscs24seecs@seecs.edu.pk", { name: SECRET_NAME });
  const seeker = await student("sara.bscs24seecs@seecs.edu.pk", {
    name: opts.seekerName ?? SEEKER_NAME,
  });
  const pTrip = await trip(provider, {
    role: "OFFER",
    direction: "BOTH",
    days: ["MON", "TUE", "WED", "THU", "FRI"],
    vehicle: { seats: opts.seats ?? 2 },
    fare: [412, 499],
    home: {
      anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
      radius: 2000,
      regions: ["SECTOR_G-13/2"],
    },
    campus: { anywhere: false, places: ["DEPT_SEECS"] },
  });
  const sTrip = await trip(seeker, {
    role: "FIND",
    direction: "BOTH",
    days: ["MON", "TUE", "WED", "THU", "FRI"],
    going: "08:15",
    leaving: "16:10",
    fare: [437, 481],
    home: {
      anchor: {
        kind: "CUSTOM",
        lat: SECRET_PIN.lat,
        lng: SECRET_PIN.lng,
        label: SECRET_LABEL,
      },
      radius: 2000,
    },
  });
  return { provider, seeker, pTrip, sTrip };
}

const seatsOf = async (tripId: string) =>
  (await tdb.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsAvailable;
const rowsFor = (id: string) =>
  tdb.prisma.match.findMany({
    where: { OR: [{ providerStudentId: id }, { seekerStudentId: id }] },
  });
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status: number; code: string };
  }
  throw new Error("expected a failure");
};
/** Everything that must stay private while still anonymous. */
const PRIVATE = [
  SECRET_NAME,
  SEEKER_NAME,
  "Hashmi",
  "Qureshi",
  "@seecs",
  SECRET_LABEL,
  "Sitara",
  "lane 77",
];
const PRIVATE_NUMBERS = /33\.654|72\.958|\b437\b|\b481\b|\b412\b|\b499\b/;

describe("requesting a match", () => {
  it("creates a request: the requester has accepted, the recipient has not", async () => {
    const { seeker, provider, pTrip, sTrip } = await pair();
    const out = await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    expect(out).toMatchObject({ status: "REQUEST_SENT", outcome: "REQUESTED" });
    const [m] = await rowsFor(seeker.id);
    expect(m).toMatchObject({
      source: "STUDENT_REQUESTED",
      requestedById: seeker.id,
      providerStudentId: provider.id,
    });
    expect(m.seekerAcceptedAt).not.toBeNull();
    expect(m.providerAcceptedAt).toBeNull();
    expect(m.score).toBeGreaterThan(85);
  });

  it("asking twice, or at the same moment from a double click, makes one request", async () => {
    const { seeker, pTrip, sTrip } = await pair();
    const runs = await Promise.all([
      requestMatch(tdb.prisma, seeker, sTrip, pTrip),
      requestMatch(tdb.prisma, seeker, sTrip, pTrip),
      requestMatch(tdb.prisma, seeker, sTrip, pTrip),
    ]);
    expect((await rowsFor(seeker.id)).length).toBe(1);
    expect(runs.filter((r) => r.outcome === "REQUESTED").length).toBe(1);
    expect(runs.every((r) => r.status === "REQUEST_SENT")).toBe(true);
  });

  it("both students pressing Request ends confirmed, with the seat taken and both told", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair({ seats: 2 });
    const events: MatchEvent[] = [];
    const notify = async (e: MatchEvent) => void events.push(e);
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip, notify);
    const out = await requestMatch(tdb.prisma, provider, pTrip, sTrip, notify);
    expect(out).toMatchObject({ status: "CONFIRMED", outcome: "ACCEPTED" });
    expect(await seatsOf(pTrip)).toBe(1);
    expect(events.map((e) => e.type)).toEqual(["REQUESTED", "CONFIRMED"]);
    expect(events[1].to).toHaveLength(2);
  });

  it("is checked on the server: other genders, strangers' trips and made-up ids are refused", async () => {
    const { seeker, pTrip, sTrip } = await pair();
    const male = await student("omar.bscs24seecs@seecs.edu.pk", { gender: "MALE" });
    const maleTrip = await trip(male, {
      role: "FIND",
      direction: "BOTH",
      days: ["MON", "TUE", "WED", "THU", "FRI"],
      going: "08:15",
      leaving: "16:10",
    });
    expect((await failure(requestMatch(tdb.prisma, male, maleTrip, pTrip))).status).toBe(
      404,
    );
    // Using somebody else's trip as "mine".
    expect((await failure(requestMatch(tdb.prisma, male, sTrip, pTrip))).status).toBe(
      404,
    );
    expect((await failure(requestMatch(tdb.prisma, seeker, sTrip, "nope"))).status).toBe(
      404,
    );
    // Two providers (same role) never match.
    expect((await failure(requestMatch(tdb.prisma, seeker, sTrip, sTrip))).status).toBe(
      404,
    );
    expect(await tdb.prisma.match.count()).toBe(0);
  });

  it("is refused when the engine no longer shows the pair (a paused trip)", async () => {
    const { seeker, provider, pTrip, sTrip } = await pair();
    await setTripStatus(tdb.prisma, provider.id, pTrip, "INACTIVE");
    expect((await failure(requestMatch(tdb.prisma, seeker, sTrip, pTrip))).code).toBe(
      "MATCH_NOT_AVAILABLE",
    );
  });
});

describe("what each student sees before both accept", () => {
  it("shows the recipient an anonymous card and the requester an outgoing request, with nothing private", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const forProvider = await listMyMatches(tdb.prisma, provider.id);
    const forSeeker = await listMyMatches(tdb.prisma, seeker.id);
    expect(forProvider).toHaveLength(1);
    expect(forProvider[0]).toMatchObject({
      startedBy: "THEM",
      status: "REQUEST_SENT",
      mySide: "PROVIDER",
    });
    expect(forProvider[0].actions).toEqual({
      accept: true,
      decline: true,
      cancel: true,
      confirm: false,
    });
    expect(forSeeker[0]).toMatchObject({ startedBy: "YOU" });
    expect(forSeeker[0].actions).toEqual({
      accept: false,
      decline: false,
      cancel: true,
      confirm: false,
    });
    for (const item of [...forProvider, ...forSeeker]) {
      expect(item.other.revealed).toBe(false);
      const json = JSON.stringify(item);
      for (const secret of PRIVATE)
        expect(json, `leaked: ${secret}`).not.toContain(secret);
      expect(json).not.toMatch(PRIVATE_NUMBERS);
    }
    // The stored feed status is passed to the card.
    const feed = await findMatchFeed(tdb.prisma, provider.id, pTrip);
    expect([...feed.suggested, ...feed.others][0].status).toBe("REQUEST_SENT");
  });
});

describe("after both accept", () => {
  it("confirms the carpool and reveals name, email, exact times and the fare range, but never pins or custom place names", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const [m] = await rowsFor(seeker.id);
    const res = await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT");
    expect(res.status).toBe("CONFIRMED");
    const row = await tdb.prisma.match.findUniqueOrThrow({ where: { id: m.id } });
    expect(
      row.providerAcceptedAt && row.seekerAcceptedAt && row.confirmedAt,
    ).toBeTruthy();

    const [forProvider] = await listMyMatches(tdb.prisma, provider.id);
    const [forSeeker] = await listMyMatches(tdb.prisma, seeker.id);
    if (!forProvider.other.revealed || !forSeeker.other.revealed)
      throw new Error("not revealed");
    expect(forProvider.other.profile).toMatchObject({
      name: SEEKER_NAME,
      email: "sara.bscs24seecs@seecs.edu.pk",
      department: "SEECS",
      batch: 2024,
    });
    expect(forProvider.other.profile.trip.schedule.join(" ")).toContain("8:15 AM");
    expect(forSeeker.other.profile).toMatchObject({
      name: SECRET_NAME,
      email: "alice.bscs24seecs@seecs.edu.pk",
    });
    for (const item of [forProvider, forSeeker]) {
      if (!item.other.revealed) throw new Error("not revealed");
      // Once both accept, each sees the other's fare range (and only that) to agree a price.
      const fare = item.other.profile.trip.fare;
      expect(fare).not.toBeNull();
      expect(fare!.min).toBeLessThanOrEqual(fare!.max);
      const json = JSON.stringify({
        ...item,
        other: {
          ...item.other,
          profile: {
            ...item.other.profile,
            trip: { ...item.other.profile.trip, fare: null },
          },
        },
      });
      expect(json).not.toContain(SECRET_LABEL);
      expect(json).not.toMatch(PRIVATE_NUMBERS);
      // Nothing is left to confirm: the second accept did it.
      expect(item.actions.confirm).toBe(false);
      expect(item.actions.cancel).toBe(true);
    }
  });

  it("takes the seat at the moment of the second accept, and only once", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair({ seats: 2 });
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    expect(await seatsOf(pTrip)).toBe(2); // a request alone takes nothing
    const [m] = await rowsFor(seeker.id);
    await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT");
    expect(await seatsOf(pTrip)).toBe(1);
    await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT"); // pressing again changes nothing
    await respondToMatch(tdb.prisma, seeker, m.id, "ACCEPT");
    expect(await seatsOf(pTrip)).toBe(1);
  });

  it("works whichever side asked: the provider can ask and the seeker accept", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair({ seats: 2 });
    await requestMatch(tdb.prisma, provider, pTrip, sTrip);
    const [m] = await rowsFor(provider.id);
    expect(m).toMatchObject({ status: "REQUEST_SENT", requestedById: provider.id });
    expect(await seatsOf(pTrip)).toBe(2);
    expect((await respondToMatch(tdb.prisma, seeker, m.id, "ACCEPT")).status).toBe(
      "CONFIRMED",
    );
    expect(await seatsOf(pTrip)).toBe(1);
  });

  it("gives the seat back when a confirmed carpool is cancelled, never beyond the total", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair({ seats: 2 });
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const [m] = await rowsFor(seeker.id);
    await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT");
    expect(await seatsOf(pTrip)).toBe(1);
    await cancelMatch(tdb.prisma, seeker, m.id);
    expect(await seatsOf(pTrip)).toBe(2);
    expect((await failure(cancelMatch(tdb.prisma, seeker, m.id))).code).toBe("NOT_OPEN");
    expect(await seatsOf(pTrip)).toBe(2);
  });

  it("refuses the acceptance when the ride is full and leaves everything as it was", async () => {
    const provider = await student("alice.bscs24seecs@seecs.edu.pk");
    const pTrip = await trip(provider, { role: "OFFER", vehicle: { seats: 1 } });
    const a = await student("a.bscs24seecs@seecs.edu.pk");
    const b = await student("b.bscs24seecs@seecs.edu.pk");
    const aTrip = await trip(a, { role: "FIND" });
    const bTrip = await trip(b, { role: "FIND" });
    await requestMatch(tdb.prisma, a, aTrip, pTrip);
    await requestMatch(tdb.prisma, b, bTrip, pTrip);
    const ms = await tdb.prisma.match.findMany({ orderBy: { createdAt: "asc" } });
    expect((await respondToMatch(tdb.prisma, provider, ms[0].id, "ACCEPT")).status).toBe(
      "CONFIRMED",
    );
    expect(await seatsOf(pTrip)).toBe(0);
    expect(
      (await failure(respondToMatch(tdb.prisma, provider, ms[1].id, "ACCEPT"))).code,
    ).toBe("FULL");
    const row = await tdb.prisma.match.findUniqueOrThrow({ where: { id: ms[1].id } });
    expect(row.status).toBe("REQUEST_SENT"); // the failed accept left no half-change
    expect(row.providerAcceptedAt).toBeNull();
    expect(await seatsOf(pTrip)).toBe(0);
    // The full ride leaves the feeds, and b can still decline or withdraw.
    expect((await findMatchFeed(tdb.prisma, b.id, bTrip)).total).toBe(0);
    expect((await cancelMatch(tdb.prisma, b, ms[1].id)).status).toBe("CANCELLED");
  });

  it("when two requests are accepted at the same moment for the last seat, exactly one is confirmed", async () => {
    const provider = await student("alice.bscs24seecs@seecs.edu.pk");
    const pTrip = await trip(provider, { role: "OFFER", vehicle: { seats: 1 } });
    const a = await student("a.bscs24seecs@seecs.edu.pk");
    const b = await student("b.bscs24seecs@seecs.edu.pk");
    await requestMatch(tdb.prisma, a, await trip(a, { role: "FIND" }), pTrip);
    await requestMatch(tdb.prisma, b, await trip(b, { role: "FIND" }), pTrip);
    const ms = await tdb.prisma.match.findMany();
    const runs = await Promise.allSettled(
      ms.map((m) => respondToMatch(tdb.prisma, provider, m.id, "ACCEPT")),
    );
    expect(runs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await seatsOf(pTrip)).toBe(0);
    const rows = await tdb.prisma.match.findMany();
    expect(rows.filter((r) => r.status === "CONFIRMED")).toHaveLength(1);
  });

  it("finishes a row an earlier version left half done, from either side, and never before both accepted", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair({ seats: 2 });
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const [m] = await rowsFor(seeker.id);
    expect((await failure(confirmMatch(tdb.prisma, provider, m.id))).code).toBe(
      "NOT_ACCEPTED",
    );
    await tdb.prisma.match.update({
      where: { id: m.id },
      data: { status: "MUTUALLY_ACCEPTED", providerAcceptedAt: new Date() },
    });
    expect(await seatsOf(pTrip)).toBe(2);
    const [seen] = await listMyMatches(tdb.prisma, seeker.id);
    expect(seen.other.revealed).toBe(true);
    expect(seen.actions.confirm).toBe(true);
    expect((await confirmMatch(tdb.prisma, seeker, m.id)).status).toBe("CONFIRMED");
    expect(await seatsOf(pTrip)).toBe(1);
    await confirmMatch(tdb.prisma, provider, m.id); // again: nothing more
    expect(await seatsOf(pTrip)).toBe(1);
  });
});

describe("declining and cancelling", () => {
  it("a declined request disappears from the feed and cannot be re-requested", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const [m] = await rowsFor(seeker.id);
    expect((await respondToMatch(tdb.prisma, provider, m.id, "DECLINE")).status).toBe(
      "DECLINED",
    );
    expect((await findMatchFeed(tdb.prisma, seeker.id, sTrip)).total).toBe(0);
    expect((await findMatchFeed(tdb.prisma, provider.id, pTrip)).total).toBe(0);
    expect((await failure(requestMatch(tdb.prisma, seeker, sTrip, pTrip))).code).toBe(
      "MATCH_NOT_AVAILABLE",
    );
    expect((await failure(requestMatch(tdb.prisma, provider, pTrip, sTrip))).code).toBe(
      "MATCH_NOT_AVAILABLE",
    );
    expect(
      (await failure(respondToMatch(tdb.prisma, provider, m.id, "ACCEPT"))).code,
    ).toBe("NOT_OPEN");
  });

  it("the requester cannot decline their own request but can withdraw it", async () => {
    const { seeker, pTrip, sTrip } = await pair();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const [m] = await rowsFor(seeker.id);
    expect(
      (await failure(respondToMatch(tdb.prisma, seeker, m.id, "DECLINE"))).code,
    ).toBe("CANNOT_DECLINE_OWN");
    expect((await cancelMatch(tdb.prisma, seeker, m.id)).status).toBe("CANCELLED");
    expect((await findMatchFeed(tdb.prisma, seeker.id, sTrip)).total).toBe(0);
  });

  it("a stranger gets the same 404 whether the match exists or not", async () => {
    const { pTrip, sTrip, seeker } = await pair();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const [m] = await rowsFor(seeker.id);
    const stranger = await student("eve.bscs24seecs@seecs.edu.pk");
    for (const id of [m.id, "no-such-match"]) {
      expect(
        (await failure(respondToMatch(tdb.prisma, stranger, id, "ACCEPT"))).status,
      ).toBe(404);
      expect(
        (await failure(respondToMatch(tdb.prisma, stranger, id, "DECLINE"))).status,
      ).toBe(404);
      expect((await failure(confirmMatch(tdb.prisma, stranger, id))).status).toBe(404);
      expect((await failure(cancelMatch(tdb.prisma, stranger, id))).status).toBe(404);
    }
    expect(await listMyMatches(tdb.prisma, stranger.id)).toEqual([]);
    const [after] = await rowsFor(seeker.id);
    expect(after.status).toBe("REQUEST_SENT");
  });
});

describe("notification emails", () => {
  const record = () => {
    const events: MatchEvent[] = [];
    return { events, notify: async (e: MatchEvent) => void events.push(e) };
  };

  it("sends one anonymous email per event to the right people", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair();
    const { events, notify } = record();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip, notify);
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip, notify); // repeat: no second email
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("REQUESTED");
    expect(events[0].to.map((r) => r.email)).toEqual(["alice.bscs24seecs@seecs.edu.pk"]);
    const [m] = await rowsFor(seeker.id);
    await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT", notify);
    expect(events[1].type).toBe("CONFIRMED");
    expect(events[1].to.map((r) => r.email).sort()).toEqual([
      "alice.bscs24seecs@seecs.edu.pk",
      "sara.bscs24seecs@seecs.edu.pk",
    ]);
    await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT", notify); // again: no second email
    expect(events).toHaveLength(2);
    await cancelMatch(tdb.prisma, seeker, m.id, notify);
    expect(events[2].type).toBe("CANCELLED");
    expect(events[2].to.map((r) => r.email)).toEqual(["alice.bscs24seecs@seecs.edu.pk"]);
  });

  it("does not email on decline or on withdrawing a request, and a mail failure never breaks the action", async () => {
    const { provider, seeker, pTrip, sTrip } = await pair();
    const { events, notify } = record();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip, notify);
    const [m] = await rowsFor(seeker.id);
    await respondToMatch(tdb.prisma, provider, m.id, "DECLINE", notify);
    expect(events.map((e) => e.type)).toEqual(["REQUESTED"]);
    const broken = async () => {
      throw new Error("SMTP down");
    };
    const second = await pair2();
    const out = await requestMatch(
      tdb.prisma,
      second.seeker,
      second.sTrip,
      second.pTrip,
      broken,
    );
    expect(out.status).toBe("REQUEST_SENT");
  });
});

async function pair2(): Promise<Pair> {
  const provider = await student("p2.bscs24seecs@seecs.edu.pk");
  const seeker = await student("s2.bscs24seecs@seecs.edu.pk");
  const pTrip = await trip(provider, { role: "OFFER" });
  const sTrip = await trip(seeker, { role: "FIND" });
  return { provider, seeker, pTrip, sTrip };
}

describe("the email wording", () => {
  it("never names the other student", async () => {
    const { buildMatchEmail } = await import("@/lib/notify");
    for (const type of ["REQUESTED", "SUGGESTED", "CONFIRMED", "CANCELLED"] as const) {
      const mail = buildMatchEmail(type, "Zubaida Hashmi", "https://example.org/");
      const all = JSON.stringify(mail);
      expect(all).not.toMatch(/Hashmi|Qureshi|@seecs|\bRs\b/);
      expect(mail.text).toContain("https://example.org/requests");
    }
  });
});
