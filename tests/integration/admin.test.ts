import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PLACES } from "../../prisma/seed-data";
import { findMatchFeed } from "@/lib/matching/service";
import {
  adminOverview,
  changeAccount,
  getProfileForAdmin,
  listMatchesForAdmin,
  previewPair,
  profileFilterSchema,
  searchProfiles,
  sendAdminRequest,
  suggestedPairs,
  tripsForPicker,
  type AdminActor,
} from "@/lib/admin/service";
import { cancelMatch, requestMatch, respondToMatch } from "@/lib/matching/requests";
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

async function admin(): Promise<AdminActor> {
  const s = await student("admin.bscs24seecs@seecs.edu.pk", {
    role: "ADMIN",
    name: "Admin Person",
  });
  return { id: s.id, role: "ADMIN" };
}

/** The plan's pair. Sara's trip has a secret pin and label and an odd fare. */
async function pair(): Promise<Pair> {
  const provider = await student("alice.bscs24seecs@seecs.edu.pk", { name: SECRET_NAME });
  const seeker = await student("sara.bscs24seecs@seecs.edu.pk", { name: SEEKER_NAME });
  const pTrip = await trip(provider, {
    role: "OFFER",
    direction: "BOTH",
    days: ["MON", "TUE", "WED", "THU", "FRI"],
    vehicle: { seats: 2 },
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

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status: number; code: string };
  }
  throw new Error("expected a failure");
};
const seatsOf = async (id: string) =>
  (await tdb.prisma.trip.findUniqueOrThrow({ where: { id } })).seatsAvailable;
const filter = (o: Record<string, unknown> = {}) => profileFilterSchema.parse(o);

describe("only administrators get in", () => {
  it("refuses a student, a missing actor and a forged role on every function", async () => {
    const { pTrip, sTrip, provider } = await pair();
    const student1 = { id: provider.id, role: "STUDENT" as const };
    for (const actor of [
      student1,
      null,
      undefined,
      { id: "x", role: "student" },
    ] as never[]) {
      const calls: Promise<unknown>[] = [
        searchProfiles(tdb.prisma, actor, filter()),
        getProfileForAdmin(tdb.prisma, actor, provider.id),
        changeAccount(tdb.prisma, actor, provider.id, "REMOVE"),
        suggestedPairs(tdb.prisma, actor),
        previewPair(tdb.prisma, actor, pTrip, sTrip),
        sendAdminRequest(tdb.prisma, actor, pTrip, sTrip),
        adminOverview(tdb.prisma, actor),
        listMatchesForAdmin(tdb.prisma, actor),
        tripsForPicker(tdb.prisma, actor, "OFFER"),
      ];
      for (const c of calls) expect((await failure(c)).status).toBe(403);
    }
    expect(await tdb.prisma.match.count()).toBe(0);
    expect(await tdb.prisma.adminAction.count()).toBe(0);
    expect(
      (await tdb.prisma.student.findUniqueOrThrow({ where: { id: provider.id } }))
        .accountStatus,
    ).toBe("ACTIVE");
  });
});

describe("searching profiles", () => {
  it("filters on every field and ignores empty ones", async () => {
    const a = await admin();
    const ann = await student("ann.bscs24seecs@seecs.edu.pk", {
      name: "Ann Khan",
      batch: 2023,
      mode: "OFFER",
    });
    await student("bob.bsds24nbs@nust.edu.pk", {
      name: "Bob Ali",
      departmentCode: "NBS",
      gender: "MALE",
      degreeLevel: "MASTERS",
      batch: 2025,
      mode: "FIND",
    });
    await student("cat.bscs24seecs@seecs.edu.pk", {
      name: "Cat Noor",
      accountStatus: "INACTIVE",
    });
    await trip(ann, { role: "OFFER", direction: "BOTH" });
    const names = async (o: Record<string, unknown>) =>
      (await searchProfiles(tdb.prisma, a, filter(o))).rows.map((r) => r.name).sort();
    expect((await names({})).length).toBe(4);
    expect(await names({ q: "bob" })).toEqual(["Bob Ali"]);
    expect(await names({ q: "KHAN" })).toEqual(["Ann Khan"]);
    expect(await names({ q: "cat.bscs" })).toEqual(["Cat Noor"]);
    expect(await names({ department: "NBS" })).toEqual(["Bob Ali"]);
    expect(await names({ batch: "2023" })).toEqual(["Ann Khan"]);
    expect(await names({ degree: "MASTERS" })).toEqual(["Bob Ali"]);
    expect(await names({ gender: "MALE" })).toEqual(["Bob Ali"]);
    expect(await names({ status: "INACTIVE" })).toEqual(["Cat Noor"]);
    expect(await names({ mode: "OFFER" })).toEqual(["Ann Khan"]);
    expect(await names({ vehicle: "CAR" })).toEqual(["Ann Khan"]);
    expect(await names({ tripType: "REGULAR" })).toEqual(["Ann Khan"]);
    expect(await names({ tripType: "ONE_TIME" })).toEqual([]);
    expect(await names({ q: "", department: "", batch: "", page: "" })).toHaveLength(4);
    expect(await names({ q: "ann", gender: "MALE" })).toEqual([]);
  });

  it("finds students by the sector or place of their trips", async () => {
    const a = await admin();
    await pair();
    const hit = await searchProfiles(tdb.prisma, a, filter({ area: "G-13/1" }));
    expect(hit.rows.map((r) => r.name)).toEqual([SECRET_NAME]);
  });

  it("pages in 25s and rejects nonsense filters", async () => {
    const a = await admin();
    for (let i = 0; i < 30; i++) await student(`s${i}.bscs24seecs@seecs.edu.pk`);
    const p1 = await searchProfiles(tdb.prisma, a, filter({ page: "1" }));
    const p2 = await searchProfiles(tdb.prisma, a, filter({ page: "2" }));
    expect([p1.total, p1.pages, p1.rows.length, p2.rows.length]).toEqual([31, 2, 25, 6]);
    expect(new Set([...p1.rows, ...p2.rows].map((r) => r.id)).size).toBe(31);
    expect(profileFilterSchema.safeParse({ batch: "abc" }).success).toBe(false);
    expect(profileFilterSchema.safeParse({ status: "DELETED" }).success).toBe(false);
    expect(profileFilterSchema.safeParse({ page: "0" }).success).toBe(false);
    expect(profileFilterSchema.safeParse({ q: "x".repeat(200) }).success).toBe(false);
  });

  it("treats a search containing quotes or SQL as plain text", async () => {
    const a = await admin();
    const r = await searchProfiles(
      tdb.prisma,
      a,
      filter({ q: '\'; DROP TABLE "Student"; --' }),
    );
    expect(r.rows).toEqual([]);
    expect((await searchProfiles(tdb.prisma, a, filter())).total).toBe(1);
  });
});

describe("viewing a profile", () => {
  it("shows identity, trips and general areas, but no fare, pin, custom place name or password hash", async () => {
    const a = await admin();
    const { seeker, provider } = await pair();
    const view = await getProfileForAdmin(tdb.prisma, a, seeker.id);
    expect(view).toMatchObject({
      name: SEEKER_NAME,
      email: "sara.bscs24seecs@seecs.edu.pk",
      trips: [{ role: "FIND" }],
    });
    const json = JSON.stringify(await getProfileForAdmin(tdb.prisma, a, seeker.id));
    expect(json).not.toContain(SECRET_LABEL);
    expect(json).not.toMatch(/33\.654|72\.958|passwordHash/);
    // Fares are private to the student: not even the administrator sees them.
    expect(json.toLowerCase()).not.toContain("fare");
    expect(json).not.toMatch(/\b437\b|\b481\b|\b412\b|\b499\b/);
    expect(view.trips[0].pickup).toEqual(["A custom place"]);
    const pv = await getProfileForAdmin(tdb.prisma, a, provider.id);
    expect(pv.trips[0].pickup).toContain("G-13/1");
    expect((await failure(getProfileForAdmin(tdb.prisma, a, "nobody"))).status).toBe(404);
  });
});

describe("deactivating, removing and restoring", () => {
  it("deactivates without touching trips, and hides the student from matching", async () => {
    const a = await admin();
    const { seeker, provider, pTrip, sTrip } = await pair();
    expect((await findMatchFeed(tdb.prisma, seeker.id, sTrip)).total).toBe(1);
    await changeAccount(tdb.prisma, a, provider.id, "DEACTIVATE");
    expect(
      (await tdb.prisma.student.findUniqueOrThrow({ where: { id: provider.id } }))
        .accountStatus,
    ).toBe("INACTIVE");
    expect(
      (await tdb.prisma.trip.findUniqueOrThrow({ where: { id: pTrip } })).status,
    ).toBe("ACTIVE");
    expect((await findMatchFeed(tdb.prisma, seeker.id, sTrip)).total).toBe(0);
    expect(
      (await failure(changeAccount(tdb.prisma, a, provider.id, "DEACTIVATE"))).code,
    ).toBe("NOT_ACTIVE");
  });

  it("removes softly: signs out, pauses trips, cancels matches, returns the seat, tells the other student, keeps the record", async () => {
    const a = await admin();
    const { seeker, provider, pTrip, sTrip } = await pair();
    await tdb.prisma.session.create({
      data: {
        studentId: seeker.id,
        tokenHash: "tok",
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const m = await tdb.prisma.match.findFirstOrThrow();
    await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT");
    expect(await seatsOf(pTrip)).toBe(1);

    const events: MatchEvent[] = [];
    await changeAccount(
      tdb.prisma,
      a,
      seeker.id,
      "REMOVE",
      async (e) => void events.push(e),
    );

    const gone = await tdb.prisma.student.findUniqueOrThrow({ where: { id: seeker.id } });
    expect(gone).toMatchObject({ accountStatus: "REMOVED", name: SEEKER_NAME });
    expect(gone.removedAt).not.toBeNull();
    expect(await tdb.prisma.session.count({ where: { studentId: seeker.id } })).toBe(0);
    expect(
      (await tdb.prisma.trip.findUniqueOrThrow({ where: { id: sTrip } })).status,
    ).toBe("INACTIVE");
    expect(
      (await tdb.prisma.match.findUniqueOrThrow({ where: { id: m.id } })).status,
    ).toBe("CANCELLED");
    expect(await seatsOf(pTrip)).toBe(2);
    expect(events).toHaveLength(1);
    expect(events[0].to.map((r) => r.email)).toEqual(["alice.bscs24seecs@seecs.edu.pk"]);
    const log = await tdb.prisma.adminAction.findFirstOrThrow({
      where: { targetId: seeker.id },
    });
    expect(log).toMatchObject({
      adminId: a.id,
      action: "REMOVE",
      meta: { from: "ACTIVE", to: "REMOVED" },
    });
    expect((await failure(changeAccount(tdb.prisma, a, seeker.id, "REMOVE"))).code).toBe(
      "ALREADY_REMOVED",
    );
    expect(
      (await failure(changeAccount(tdb.prisma, a, seeker.id, "DEACTIVATE"))).code,
    ).toBe("NOT_ACTIVE");
  });

  it("restores as inactive so the student chooses when to reappear", async () => {
    const a = await admin();
    const { seeker, sTrip } = await pair();
    await changeAccount(tdb.prisma, a, seeker.id, "REMOVE");
    expect(
      (
        await failure(
          changeAccount(tdb.prisma, a, seeker.id, "RESTORE").then(() =>
            changeAccount(tdb.prisma, a, seeker.id, "RESTORE"),
          ),
        )
      ).code,
    ).toBe("NOT_REMOVED");
    const s = await tdb.prisma.student.findUniqueOrThrow({ where: { id: seeker.id } });
    expect(s).toMatchObject({ accountStatus: "INACTIVE", removedAt: null });
    expect(
      (await tdb.prisma.trip.findUniqueOrThrow({ where: { id: sTrip } })).status,
    ).toBe("INACTIVE");
  });

  it("cannot be used on yourself, another admin or a made-up student", async () => {
    const a = await admin();
    const other = await student("admin2.bscs24seecs@seecs.edu.pk", { role: "ADMIN" });
    expect((await failure(changeAccount(tdb.prisma, a, a.id, "REMOVE"))).code).toBe(
      "SELF",
    );
    expect((await failure(changeAccount(tdb.prisma, a, other.id, "REMOVE"))).code).toBe(
      "ADMIN_TARGET",
    );
    expect((await failure(changeAccount(tdb.prisma, a, "nobody", "REMOVE"))).status).toBe(
      404,
    );
    expect(await tdb.prisma.adminAction.count()).toBe(0);
  });
});

describe("suggested pairs and manual pairing", () => {
  it("lists strong pairs best first, never a man with a woman and never a student with themselves", async () => {
    const a = await admin();
    const { provider, seeker } = await pair();
    const man = await student("omar.bscs24seecs@seecs.edu.pk", { gender: "MALE" });
    await trip(man, {
      role: "FIND",
      direction: "BOTH",
      days: ["MON", "TUE", "WED", "THU", "FRI"],
      going: "08:15",
      leaving: "16:10",
    });
    // An Either student with an offer and a request of their own must not be paired with themselves.
    const both = await student("either.bscs24seecs@seecs.edu.pk", { gender: "MALE" });
    await trip(both, {
      role: "OFFER",
      direction: "BOTH",
      days: ["MON", "TUE", "WED", "THU", "FRI"],
    });
    await trip(both, {
      role: "FIND",
      direction: "BOTH",
      days: ["MON", "TUE", "WED", "THU", "FRI"],
    });
    const rows = await suggestedPairs(tdb.prisma, a);
    const women = rows.filter((r) => r.provider.id === provider.id);
    expect(women).toHaveLength(1);
    expect(women[0]).toMatchObject({
      seeker: { id: seeker.id },
      status: "SYSTEM_SUGGESTED",
    });
    expect(women[0].score).toBeGreaterThan(85);
    for (const r of rows) {
      expect(r.provider.id).not.toBe(r.seeker.id);
      expect(
        [r.provider.id, r.seeker.id].includes(provider.id) &&
          [r.provider.id, r.seeker.id].includes(man.id),
      ).toBe(false);
    }
    expect(rows.map((r) => r.score)).toEqual(
      [...rows.map((r) => r.score)].sort((x, y) => y - x),
    );
  });

  it("shows an existing request's status and hides declined pairs", async () => {
    const a = await admin();
    const { provider, seeker, pTrip, sTrip } = await pair();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    expect((await suggestedPairs(tdb.prisma, a))[0].status).toBe("REQUEST_SENT");
    const m = await tdb.prisma.match.findFirstOrThrow();
    await respondToMatch(tdb.prisma, provider, m.id, "DECLINE");
    expect(await suggestedPairs(tdb.prisma, a)).toEqual([]);
  });

  it("leaves out inactive and removed students", async () => {
    const a = await admin();
    const { seeker } = await pair();
    await changeAccount(tdb.prisma, a, seeker.id, "DEACTIVATE");
    expect(await suggestedPairs(tdb.prisma, a)).toEqual([]);
  });

  it("previews the engine's score for any two trips, and explains why a pair cannot match", async () => {
    const a = await admin();
    const { pTrip, sTrip } = await pair();
    const ok = await previewPair(tdb.prisma, a, pTrip, sTrip);
    expect(ok.result.match && ok.result.score).toBeGreaterThan(85);
    expect(ok.result.match && ok.result.explanation.length).toBeGreaterThan(2);
    const man = await student("omar.bscs24seecs@seecs.edu.pk", { gender: "MALE" });
    const mTrip = await trip(man, {
      role: "FIND",
      direction: "BOTH",
      days: ["MON", "TUE", "WED", "THU", "FRI"],
    });
    const no = await previewPair(tdb.prisma, a, pTrip, mTrip);
    expect(no.result).toEqual({
      match: false,
      reason: "The students are not in the same gender group.",
    });
    expect((await failure(previewPair(tdb.prisma, a, sTrip, pTrip))).code).toBe(
      "WRONG_ROLES",
    );
    expect((await failure(previewPair(tdb.prisma, a, pTrip, "nope"))).status).toBe(404);
  });
});

describe("sending a pairing to both students", () => {
  const record = () => {
    const events: MatchEvent[] = [];
    return { events, notify: async (e: MatchEvent) => void events.push(e) };
  };

  it("creates a pending request nobody has accepted, and emails both without naming the other", async () => {
    const a = await admin();
    const { provider, seeker, pTrip, sTrip } = await pair();
    const { events, notify } = record();
    const out = await sendAdminRequest(tdb.prisma, a, pTrip, sTrip, notify);
    const m = await tdb.prisma.match.findUniqueOrThrow({ where: { id: out.matchId } });
    expect(m).toMatchObject({
      source: "ADMIN_CREATED",
      status: "PENDING",
      requestedById: null,
      providerAcceptedAt: null,
      seekerAcceptedAt: null,
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("SUGGESTED");
    expect(events[0].to.map((r) => r.email).sort()).toEqual([
      "alice.bscs24seecs@seecs.edu.pk",
      "sara.bscs24seecs@seecs.edu.pk",
    ]);
    expect((await tdb.prisma.adminAction.findFirstOrThrow()).action).toBe(
      "SEND_MATCH_REQUEST",
    );
    // Each student can answer, and sees only an anonymous card.
    for (const [who, secret] of [
      [provider, SEEKER_NAME],
      [seeker, SECRET_NAME],
    ] as const) {
      const [item] = await listMyMatches(tdb.prisma, who.id);
      expect(item).toMatchObject({ status: "PENDING", startedBy: "SYSTEM" });
      expect(item.actions).toMatchObject({ accept: true, decline: true });
      expect(item.other.revealed).toBe(false);
      const json = JSON.stringify(item);
      expect(json).not.toContain(secret);
      expect(json).not.toContain(SECRET_LABEL);
      expect(json).not.toMatch(/33\.654|72\.958|\b437\b|\b481\b|@seecs/);
    }
  });

  it("never forces a match: one acceptance is not enough, the second confirms and reveals the profiles", async () => {
    const a = await admin();
    const { provider, seeker, pTrip, sTrip } = await pair();
    const out = await sendAdminRequest(tdb.prisma, a, pTrip, sTrip);
    await respondToMatch(tdb.prisma, seeker, out.matchId, "ACCEPT");
    expect(
      (await tdb.prisma.match.findUniqueOrThrow({ where: { id: out.matchId } })).status,
    ).toBe("PENDING");
    const [still] = await listMyMatches(tdb.prisma, provider.id);
    expect(still.other.revealed).toBe(false);
    expect(
      (await tdb.prisma.trip.findUniqueOrThrow({ where: { id: pTrip } })).seatsAvailable,
    ).toBe(2);
    await respondToMatch(tdb.prisma, provider, out.matchId, "ACCEPT");
    const [done] = await listMyMatches(tdb.prisma, provider.id);
    expect(done.status).toBe("CONFIRMED");
    expect(done.other.revealed && done.other.profile.name).toBe(SEEKER_NAME);
    expect(
      (await tdb.prisma.trip.findUniqueOrThrow({ where: { id: pTrip } })).seatsAvailable,
    ).toBe(1);
  });

  it("is not sent twice, not sent for a pair the engine refuses, and not pushed on a pair that said no", async () => {
    const a = await admin();
    const { provider, pTrip, sTrip } = await pair();
    const out = await sendAdminRequest(tdb.prisma, a, pTrip, sTrip);
    expect((await failure(sendAdminRequest(tdb.prisma, a, pTrip, sTrip))).code).toBe(
      "ALREADY_EXISTS",
    );
    await respondToMatch(tdb.prisma, provider, out.matchId, "DECLINE");
    const again = await failure(sendAdminRequest(tdb.prisma, a, pTrip, sTrip));
    expect(again.code).toBe("ALREADY_EXISTS");
    const man = await student("omar.bscs24seecs@seecs.edu.pk", { gender: "MALE" });
    const mTrip = await trip(man, {
      role: "FIND",
      direction: "BOTH",
      days: ["MON", "TUE", "WED", "THU", "FRI"],
    });
    expect((await failure(sendAdminRequest(tdb.prisma, a, pTrip, mTrip))).code).toBe(
      "NOT_A_MATCH",
    );
    expect(await tdb.prisma.match.count()).toBe(1);
  });

  it("sends only once when two admins click at the same moment", async () => {
    const a = await admin();
    const { pTrip, sTrip } = await pair();
    const runs = await Promise.allSettled([
      sendAdminRequest(tdb.prisma, a, pTrip, sTrip),
      sendAdminRequest(tdb.prisma, a, pTrip, sTrip),
      sendAdminRequest(tdb.prisma, a, pTrip, sTrip),
    ]);
    expect(runs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await tdb.prisma.match.count()).toBe(1);
  });
});

describe("overview and match lists", () => {
  it("counts students and requests, and filters matches by status", async () => {
    const a = await admin();
    const { seeker, pTrip, sTrip } = await pair();
    await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
    const o = await adminOverview(tdb.prisma, a);
    expect(o.students.ACTIVE).toBe(3);
    expect(o.matches.REQUEST_SENT).toBe(1);
    expect(o.activeTrips).toBe(2);
    const sent = await listMatchesForAdmin(tdb.prisma, a, { status: "REQUEST_SENT" });
    expect(sent.rows).toHaveLength(1);
    expect(sent.rows[0]).toMatchObject({
      source: "STUDENT_REQUESTED",
      provider: { name: SECRET_NAME },
      seeker: { name: SEEKER_NAME },
    });
    expect(
      (await listMatchesForAdmin(tdb.prisma, a, { status: "CONFIRMED" })).rows,
    ).toEqual([]);
    expect((await listMatchesForAdmin(tdb.prisma, a, { status: "bogus" })).total).toBe(1);
  });

  it("offers only active, verified students' trips in the pickers", async () => {
    const a = await admin();
    const { provider } = await pair();
    expect(
      (await tripsForPicker(tdb.prisma, a, "OFFER")).map((t) => t.label)[0],
    ).toContain(SECRET_NAME);
    expect(await tripsForPicker(tdb.prisma, a, "OFFER", "zzz")).toEqual([]);
    await changeAccount(tdb.prisma, a, provider.id, "DEACTIVATE");
    expect(await tripsForPicker(tdb.prisma, a, "OFFER")).toEqual([]);
  });
});
