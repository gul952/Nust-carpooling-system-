import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PLACES } from "../../prisma/seed-data";
import { findMatchFeed } from "@/lib/matching/service";
import {
  AuthError,
  loginStudent,
  registerStudent,
  verifyEmail,
  type AuthDeps,
  type Mailer,
} from "@/lib/auth/service";
import { registerSchema } from "@/lib/auth/validation";
import { suggestedPairs } from "@/lib/admin/service";
import { setMode } from "@/lib/profile/service";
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

// ───────── real sign-up: registration, emailed code, verification, login ─────────
const sent: { to: string; code: string }[] = [];
const mailer: Mailer = {
  async sendVerificationCode({ to, code }) {
    sent.push({ to, code });
  },
  async sendPasswordResetCode() {},
  async sendPasswordChangedNotice() {},
};
const deps = (): AuthDeps => ({
  db: tdb.prisma,
  mailer,
  secret: "e2e-secret-e2e-secret-e2e-secret-123",
  now: () => new Date("2026-10-10T08:00:00Z"),
});

/** A student the way a real one arrives: register, receive the code by email, verify, log in, choose. */
async function signUp(
  name: string,
  email: string,
  gender: "MALE" | "FEMALE",
): Promise<Actor> {
  await registerStudent(
    deps(),
    registerSchema.parse({
      name,
      departmentCode: "SEECS",
      batch: 2024,
      gender,
      degreeLevel: "BACHELORS",
      email,
      password: "longenough123",
    }),
  );
  const code = sent.filter((m) => m.to === email).at(-1)!.code;
  await verifyEmail(deps(), { email, code });
  const session = await loginStudent(deps(), { email, password: "longenough123" });
  await setMode(tdb.prisma, session.student.id, "EITHER");
  return { id: session.student.id, mode: "EITHER" };
}

const WEEK = ["MON", "TUE", "WED", "THU", "FRI"];
/** The tests run "on" this day, before the concert, so they never depend on the real date. */
const NOW = new Date("2026-10-10T08:00:00Z");
const feedOf = async (a: Actor, tripId: string) => {
  const f = await findMatchFeed(tdb.prisma, a.id, tripId, NOW);
  return [...f.suggested, ...f.others];
};
const seatsOf = async (id: string) =>
  (await tdb.prisma.trip.findUniqueOrThrow({ where: { id } })).seatsAvailable;
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status: number; code: string };
  }
  throw new Error("expected a failure");
};

describe("plan section 59: the regular commute, from sign-up to a confirmed carpool", () => {
  it("runs the whole story", async () => {
    sent.length = 0;
    // The two women of the example, and a man who must never see or be seen by them.
    const alice = await signUp("Alice Khan", "alice.bscs24seecs@seecs.edu.pk", "FEMALE");
    const sara = await signUp("Sara Malik", "sara.bscs24seecs@seecs.edu.pk", "FEMALE");
    const omar = await signUp("Omar Raza", "omar.bscs24seecs@seecs.edu.pk", "MALE");

    // Alice offers: car, 2 seats, G-13/1, radius 2 km, areas G-13/1 and G-13/2, drop-off NUST/SEECS,
    // Monday to Friday 8:00 and 4:00 pm, +-20 minutes, fare Rs 400 to 500.
    const aliceTrip = await trip(alice, {
      role: "OFFER",
      direction: "BOTH",
      days: WEEK,
      going: "08:00",
      leaving: "16:00",
      flex: 20,
      fare: [400, 500],
      vehicle: { vehicleType: "CAR", seats: 2 },
      home: {
        anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
        radius: 2000,
        regions: ["SECTOR_G-13/2"],
      },
      campus: { anywhere: false, places: ["DEPT_SEECS"] },
    });
    // Sara finds: G-13/2, wants NUST, 8:15 and 4:10, car, fare Rs 350 to 450.
    const saraTrip = await trip(sara, {
      role: "FIND",
      direction: "BOTH",
      days: WEEK,
      going: "08:15",
      leaving: "16:10",
      flex: 20,
      fare: [350, 450],
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 2000 },
      campus: { anywhere: true },
    });
    await trip(omar, {
      role: "FIND",
      direction: "BOTH",
      days: WEEK,
      going: "08:15",
      leaving: "16:10",
    });

    // The system finds her, around 91 percent (the plan's figure), and explains why.
    const found = await feedOf(alice, aliceTrip);
    expect(found).toHaveLength(1); // the man is not there
    const card = found[0];
    expect(card.score).toBeGreaterThanOrEqual(88);
    expect(card.score).toBeLessThanOrEqual(95);
    expect(card.compatibleDays).toEqual(WEEK);
    const explanation = JSON.stringify(card.explanation);
    expect(explanation).toMatch(/[Pp]ickup/);
    expect(explanation).toMatch(/[Ff]are/);
    // The anonymous card shows the plan's fields and nothing private.
    const json = JSON.stringify(card);
    expect(json).not.toMatch(/Sara|Malik|@seecs|\b350\b|\b450\b/);
    expect(card).toMatchObject({ department: { code: "SEECS" }, batch: 2024 });
    // ...and the man's feed has neither woman.
    expect(
      await feedOf(
        omar,
        (await tdb.prisma.trip.findFirstOrThrow({ where: { studentId: omar.id } })).id,
      ),
    ).toEqual([]);

    // Alice clicks Request Match. Sara receives it; she still sees only an anonymous card.
    const events: MatchEvent[] = [];
    const notify = async (e: MatchEvent) => void events.push(e);
    await requestMatch(tdb.prisma, alice, aliceTrip, card.tripId, notify);
    expect(events.map((e) => e.type)).toEqual(["REQUESTED"]);
    const [incoming] = await listMyMatches(tdb.prisma, sara.id);
    expect(incoming).toMatchObject({ status: "REQUEST_SENT", startedBy: "THEM" });
    expect(incoming.other.revealed).toBe(false);
    expect(JSON.stringify(incoming)).not.toMatch(/Alice|Khan|alice\.bscs/);
    const [outgoing] = await listMyMatches(tdb.prisma, alice.id);
    expect(outgoing.other.revealed).toBe(false); // the requester is not given the profile early
    expect(await seatsOf(aliceTrip)).toBe(2);

    // She accepts: Match Confirmed, full profiles visible, a seat taken.
    await respondToMatch(tdb.prisma, sara, incoming.id, "ACCEPT", notify);
    expect(events.map((e) => e.type)).toEqual(["REQUESTED", "CONFIRMED"]);
    const [forAlice] = await listMyMatches(tdb.prisma, alice.id);
    const [forSara] = await listMyMatches(tdb.prisma, sara.id);
    expect(forAlice.status).toBe("CONFIRMED");
    if (!forAlice.other.revealed || !forSara.other.revealed)
      throw new Error("not revealed");
    expect(forAlice.other.profile).toMatchObject({
      name: "Sara Malik",
      email: "sara.bscs24seecs@seecs.edu.pk",
    });
    expect(forSara.other.profile).toMatchObject({
      name: "Alice Khan",
      email: "alice.bscs24seecs@seecs.edu.pk",
    });
    expect(forAlice.other.profile.trip.schedule.join(" ")).toContain("8:15 AM");
    // The exact pickup point and the fare are left to the students: not in the profile.
    expect(JSON.stringify([forAlice, forSara]).toLowerCase()).not.toContain("fare");
    expect(await seatsOf(aliceTrip)).toBe(1);
    // Her ride still has a seat, so it can serve another suitable passenger (plan section 22).
    const other = await signUp("Hina Ali", "hina.bscs24seecs@seecs.edu.pk", "FEMALE");
    await trip(other, {
      role: "FIND",
      direction: "BOTH",
      days: WEEK,
      going: "08:10",
      leaving: "16:05",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 2000 },
    });
    expect((await feedOf(alice, aliceTrip)).map((c) => c.status)).toContain(null);
  });

  it("does not recommend a pair whose fare ranges do not overlap (section 23)", async () => {
    const alice = await signUp("Alice Khan", "alice.bscs24seecs@seecs.edu.pk", "FEMALE");
    const sara = await signUp("Sara Malik", "sara.bscs24seecs@seecs.edu.pk", "FEMALE");
    const aliceTrip = await trip(alice, { role: "OFFER", days: WEEK, fare: [500, 600] });
    const saraTrip = await trip(sara, { role: "FIND", days: WEEK, fare: [300, 400] });
    expect(await feedOf(alice, aliceTrip)).toEqual([]);
    expect(await feedOf(sara, saraTrip)).toEqual([]);
    expect(
      (await failure(requestMatch(tdb.prisma, sara, saraTrip, aliceTrip))).code,
    ).toBe("MATCH_NOT_AVAILABLE");
    // With the plan's overlapping ranges (400-500 against 350-450) they are recommended.
    await tdb.prisma.trip.update({
      where: { id: aliceTrip },
      data: { fareMin: 400, fareMax: 500 },
    });
    await tdb.prisma.trip.update({
      where: { id: saraTrip },
      data: { fareMin: 350, fareMax: 450 },
    });
    expect(await feedOf(alice, aliceTrip)).toHaveLength(1);
  });

  it("fills the car and then stops recommending it (section 22)", async () => {
    const provider = await signUp(
      "Alice Khan",
      "alice.bscs24seecs@seecs.edu.pk",
      "FEMALE",
    );
    const pTrip = await trip(provider, {
      role: "OFFER",
      days: WEEK,
      vehicle: { vehicleType: "CAR", seats: 1 },
    });
    const s1 = await signUp("Sara Malik", "sara.bscs24seecs@seecs.edu.pk", "FEMALE");
    const s2 = await signUp("Hina Ali", "hina.bscs24seecs@seecs.edu.pk", "FEMALE");
    const t1 = await trip(s1, { role: "FIND", days: WEEK });
    const t2 = await trip(s2, { role: "FIND", days: WEEK });
    await requestMatch(tdb.prisma, s1, t1, pTrip);
    const [m] = await listMyMatches(tdb.prisma, provider.id);
    await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT");
    expect(await seatsOf(pTrip)).toBe(0);
    expect(await feedOf(s2, t2)).toEqual([]); // Full: no longer recommended
    expect((await failure(requestMatch(tdb.prisma, s2, t2, pTrip))).code).toBe(
      "MATCH_NOT_AVAILABLE",
    );
  });
});

describe("plan section 60: the concert, a one-time trip next to a regular commute", () => {
  const concert = { name: "NUST Concert", date: "2026-10-15" };
  const home = { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 2000 };

  it("recommends another woman attending the same event, and keeps the regular commute untouched", async () => {
    const me = await signUp("Alice Khan", "alice.bscs24seecs@seecs.edu.pk", "FEMALE");
    const regular = await trip(me, { role: "FIND", days: WEEK });
    // Return trip: from NUST to G-13/1 at 8:00 pm, +-20 minutes.
    const event = await trip(me, {
      role: "FIND",
      direction: "FROM_NUST",
      event: concert,
      leaving: "20:00",
      flex: 20,
      home,
    });
    const friend = await signUp("Sara Malik", "sara.bscs24seecs@seecs.edu.pk", "FEMALE");
    const fTrip = await trip(friend, {
      role: "OFFER",
      direction: "FROM_NUST",
      event: concert,
      leaving: "20:15",
      flex: 20,
      home,
    });
    const man = await signUp("Omar Raza", "omar.bscs24seecs@seecs.edu.pk", "MALE");
    await trip(man, {
      role: "OFFER",
      direction: "FROM_NUST",
      event: concert,
      leaving: "20:15",
      flex: 20,
      home,
    });

    const found = await feedOf(me, event);
    expect(found).toHaveLength(1); // same gender, same event, same date, nearby, compatible time
    expect(found[0].tripId).toBe(fTrip);
    expect(found[0].score).toBeGreaterThanOrEqual(85);
    expect(JSON.stringify(found[0])).toMatch(/NUST Concert/);
    // The event trip is matched on its own; the regular commute is not mixed up with it.
    expect((await feedOf(me, regular)).map((c) => c.tripId)).not.toContain(fTrip);

    // The same anonymous, request, mutual acceptance, full profile process applies.
    await requestMatch(tdb.prisma, me, event, fTrip, undefined, NOW);
    const [m] = await listMyMatches(tdb.prisma, friend.id);
    expect(m.other.revealed).toBe(false);
    await respondToMatch(tdb.prisma, friend, m.id, "ACCEPT");
    const [done] = await listMyMatches(tdb.prisma, me.id);
    expect(done.other.revealed && done.other.profile.name).toBe("Sara Malik");
    expect(done.other.revealed && done.other.profile.trip.event).toEqual({
      name: "NUST Concert",
      date: "2026-10-15",
    });
  });

  it("does not match a trip on a different date, but is not strict about the event's wording", async () => {
    const me = await signUp("Alice Khan", "alice.bscs24seecs@seecs.edu.pk", "FEMALE");
    const mine = await trip(me, {
      role: "FIND",
      direction: "FROM_NUST",
      event: concert,
      leaving: "20:00",
      flex: 20,
      home,
    });
    const a = await signUp("Sara Malik", "sara.bscs24seecs@seecs.edu.pk", "FEMALE");
    await trip(a, {
      role: "OFFER",
      direction: "FROM_NUST",
      event: { name: "NUST Concert", date: "2026-10-16" },
      leaving: "20:00",
      flex: 20,
      home,
    });
    expect(await feedOf(me, mine)).toEqual([]); // wrong date: cannot physically happen
    const b = await signUp("Hina Ali", "hina.bscs24seecs@seecs.edu.pk", "FEMALE");
    const sameDay = await trip(b, {
      role: "OFFER",
      direction: "FROM_NUST",
      event: { name: "Spring Fest night", date: "2026-10-15" },
      leaving: "20:00",
      flex: 20,
      home,
    });
    const found = await feedOf(me, mine);
    expect(found.map((c) => c.tripId)).toEqual([sameDay]); // same day, different wording: still viable
  });
});

describe("a finished event stops matching", () => {
  const concert = { name: "NUST Concert", date: "2026-10-15" };
  const home = { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 2000 };
  const lastMinuteOfTheDay = new Date("2026-10-15T18:59:00Z"); // 23:59 in Pakistan
  const nextMorning = new Date("2026-10-15T19:01:00Z"); // 00:01 the day after

  async function pairForConcert() {
    const me = await signUp("Alice Khan", "alice.bscs24seecs@seecs.edu.pk", "FEMALE");
    const mine = await trip(me, {
      role: "FIND",
      direction: "FROM_NUST",
      event: concert,
      leaving: "20:00",
      flex: 20,
      home,
    });
    const friend = await signUp("Sara Malik", "sara.bscs24seecs@seecs.edu.pk", "FEMALE");
    const theirs = await trip(friend, {
      role: "OFFER",
      direction: "FROM_NUST",
      event: concert,
      leaving: "20:15",
      flex: 20,
      home,
    });
    return { me, mine, friend, theirs };
  }

  it("still matches all through the event day", async () => {
    const { me, mine } = await pairForConcert();
    const feed = await findMatchFeed(tdb.prisma, me.id, mine, lastMinuteOfTheDay);
    expect(feed.state).toBe("READY");
    expect(feed.total).toBe(1);
  });

  it("matches nobody the day after, tells the owner the event ended, and refuses new requests", async () => {
    const { me, mine, friend, theirs } = await pairForConcert();
    const feed = await findMatchFeed(tdb.prisma, me.id, mine, nextMorning);
    expect(feed).toMatchObject({ state: "ENDED", total: 0, suggested: [], others: [] });
    expect((await findMatchFeed(tdb.prisma, friend.id, theirs, nextMorning)).state).toBe(
      "ENDED",
    );
    const err = await failure(
      requestMatch(tdb.prisma, me, mine, theirs, undefined, nextMorning),
    );
    expect(err.code).toBe("MATCH_NOT_AVAILABLE");
    expect(await tdb.prisma.match.count()).toBe(0);
  });

  it("is left out of the administrator's suggestions, but regular commutes are not affected", async () => {
    const { me } = await pairForConcert();
    const admin = await signUp(
      "Admin Person",
      "admin.bscs24seecs@seecs.edu.pk",
      "FEMALE",
    );
    await tdb.prisma.student.update({ where: { id: admin.id }, data: { role: "ADMIN" } });
    const actor = { id: admin.id, role: "ADMIN" as const };
    expect(
      (await suggestedPairs(tdb.prisma, actor, { now: lastMinuteOfTheDay })).length,
    ).toBe(1);
    expect(await suggestedPairs(tdb.prisma, actor, { now: nextMorning })).toEqual([]);
    // A regular commute made at the same time keeps matching long after the concert.
    const p = await trip(me, { role: "OFFER", days: WEEK });
    const b = await signUp("Hina Ali", "hina.bscs24seecs@seecs.edu.pk", "FEMALE");
    await trip(b, { role: "FIND", days: WEEK });
    const later = new Date("2027-03-01T00:00:00Z");
    expect((await findMatchFeed(tdb.prisma, me.id, p, later)).total).toBe(1);
  });

  it("keeps an already confirmed carpool for the finished event visible", async () => {
    const { me, mine, friend, theirs } = await pairForConcert();
    await requestMatch(tdb.prisma, me, mine, theirs, undefined, NOW);
    const [m] = await listMyMatches(tdb.prisma, friend.id);
    await respondToMatch(tdb.prisma, friend, m.id, "ACCEPT");
    const [after] = await listMyMatches(tdb.prisma, me.id, nextMorning);
    expect(after.status).toBe("CONFIRMED");
    expect(after.other.revealed).toBe(true);
  });
});

describe("sign-up cannot be skipped", () => {
  it("an unverified student cannot log in, and never reaches a match", async () => {
    sent.length = 0;
    await registerStudent(
      deps(),
      registerSchema.parse({
        name: "No Code",
        departmentCode: "SEECS",
        batch: 2024,
        gender: "FEMALE",
        degreeLevel: "BACHELORS",
        email: "nocode.bscs24seecs@seecs.edu.pk",
        password: "longenough123",
      }),
    );
    const err = await loginStudent(deps(), {
      email: "nocode.bscs24seecs@seecs.edu.pk",
      password: "longenough123",
    }).then(
      () => null,
      (e) => e,
    );
    expect(err).toBeInstanceOf(AuthError);
    expect((err as AuthError).code).toBe("EMAIL_NOT_VERIFIED");
  });
});
