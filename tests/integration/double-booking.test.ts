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
import { buildMatchEmail, type MatchEvent } from "@/lib/notify";
import { sendAdminRequest } from "@/lib/admin/service";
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

const WEEK = ["MON", "TUE", "WED", "THU", "FRI"];
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { status: number; code: string; message: string };
  }
  throw new Error("expected a failure");
};
const seatsOf = async (id: string) =>
  (await tdb.prisma.trip.findUniqueOrThrow({ where: { id } })).seatsAvailable;
const matchFor = (seekerId: string, providerId: string) =>
  tdb.prisma.match.findFirstOrThrow({
    where: { seekerStudentId: seekerId, providerStudentId: providerId },
  });
const record = () => {
  const events: MatchEvent[] = [];
  return { events, notify: async (e: MatchEvent) => void events.push(e) };
};

/** Confirms a carpool the normal way: the seeker asks, the provider accepts. */
async function book(seeker: Actor, sTrip: string, provider: Actor, pTrip: string) {
  await requestMatch(tdb.prisma, seeker, sTrip, pTrip);
  const m = await matchFor(seeker.id, provider.id);
  await respondToMatch(tdb.prisma, provider, m.id, "ACCEPT");
  return m.id;
}

async function twoProviders(opts: {
  seeker?: { days?: string[]; direction?: "TO_NUST" | "FROM_NUST" | "BOTH" };
  a?: { days?: string[]; direction?: "TO_NUST" | "FROM_NUST" | "BOTH" };
  b?: { days?: string[]; direction?: "TO_NUST" | "FROM_NUST" | "BOTH" };
}) {
  const seeker = await student("sara.bscs24seecs@seecs.edu.pk", { name: "Sara Malik" });
  const pa = await student("alice.bscs24seecs@seecs.edu.pk", { name: "Alice Khan" });
  const pb = await student("bina.bscs24seecs@seecs.edu.pk", { name: "Bina Shah" });
  const sTrip = await trip(seeker, {
    role: "FIND",
    direction: opts.seeker?.direction ?? "BOTH",
    days: opts.seeker?.days ?? WEEK,
  });
  const aTrip = await trip(pa, {
    role: "OFFER",
    direction: opts.a?.direction ?? "BOTH",
    days: opts.a?.days ?? WEEK,
    vehicle: { seats: 2 },
  });
  const bTrip = await trip(pb, {
    role: "OFFER",
    direction: opts.b?.direction ?? "BOTH",
    days: opts.b?.days ?? WEEK,
    vehicle: { seats: 2 },
  });
  return { seeker, pa, pb, sTrip, aTrip, bTrip };
}

describe("a seeker cannot be booked twice for the same ride", () => {
  it("refuses a second request for the same days and directions, and says how to fix it", async () => {
    const { seeker, pa, sTrip, aTrip, bTrip } = await twoProviders({});
    await book(seeker, sTrip, pa, aTrip);
    const err = await failure(requestMatch(tdb.prisma, seeker, sTrip, bTrip));
    expect(err).toMatchObject({ status: 409, code: "SEEKER_BOOKED" });
    expect(err.message).toMatch(/Withdraw it first/);
    expect(await tdb.prisma.match.count()).toBe(1); // no request was created
    expect(await seatsOf(bTrip)).toBe(2);
  });

  it("refuses a provider's request to a seeker who is already booked for those days", async () => {
    const { seeker, pa, pb, sTrip, aTrip, bTrip } = await twoProviders({});
    await book(seeker, sTrip, pa, aTrip);
    const err = await failure(requestMatch(tdb.prisma, pb, bTrip, sTrip));
    expect(err).toMatchObject({ status: 409, code: "SEEKER_BOOKED" });
    expect(err.message).toMatch(/already has a confirmed carpool/);
    expect(await tdb.prisma.match.count()).toBe(1);
  });

  it("lets a request that was sent earlier wait, but refuses to confirm it", async () => {
    const { seeker, pa, pb, sTrip, aTrip, bTrip } = await twoProviders({});
    await requestMatch(tdb.prisma, seeker, sTrip, aTrip);
    await requestMatch(tdb.prisma, seeker, sTrip, bTrip); // both still open: nothing is booked yet
    const mA = await matchFor(seeker.id, pa.id);
    const mB = await matchFor(seeker.id, pb.id);
    await respondToMatch(tdb.prisma, pa, mA.id, "ACCEPT"); // now Alice's carpool is confirmed
    const err = await failure(respondToMatch(tdb.prisma, pb, mB.id, "ACCEPT"));
    expect(err).toMatchObject({ status: 409, code: "SEEKER_BOOKED" });
    const after = await tdb.prisma.match.findUniqueOrThrow({ where: { id: mB.id } });
    expect(after.status).toBe("REQUEST_SENT"); // nothing half-done
    expect(after.providerAcceptedAt).toBeNull();
    expect(await seatsOf(bTrip)).toBe(2);
    // Bina can simply decline it.
    expect((await respondToMatch(tdb.prisma, pb, mB.id, "DECLINE")).status).toBe(
      "DECLINED",
    );
  });

  it("is lifted by withdrawing the first carpool, which frees the seat and tells that provider by name", async () => {
    const { seeker, pa, pb, sTrip, aTrip, bTrip } = await twoProviders({});
    const first = await book(seeker, sTrip, pa, aTrip);
    expect(await seatsOf(aTrip)).toBe(1);
    const { events, notify } = record();
    await cancelMatch(tdb.prisma, seeker, first, notify);
    expect(await seatsOf(aTrip)).toBe(2);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "CANCELLED", by: "Sara Malik" });
    expect(events[0].to.map((r) => r.email)).toEqual(["alice.bscs24seecs@seecs.edu.pk"]);
    const mail = buildMatchEmail(
      "CANCELLED",
      "Alice Khan",
      "https://x.org",
      "Sara Malik",
    );
    expect(mail.text).toContain("Sara Malik has withdrawn from your carpool");
    // Now the second one goes through.
    expect((await book(seeker, sTrip, pb, bTrip)).length).toBeGreaterThan(5);
    expect(await seatsOf(bTrip)).toBe(1);
  });

  it("does not block different days or different directions", async () => {
    // Different days: Alice covers Monday to Wednesday, Bina Thursday and Friday.
    const d = await twoProviders({
      a: { days: ["MON", "TUE", "WED"] },
      b: { days: ["THU", "FRI"] },
    });
    await book(d.seeker, d.sTrip, d.pa, d.aTrip);
    await book(d.seeker, d.sTrip, d.pb, d.bTrip);
    expect(await tdb.prisma.match.count({ where: { status: "CONFIRMED" } })).toBe(2);
  });

  it("does not block the other direction", async () => {
    await tdb.reset();
    const d = await twoProviders({
      a: { direction: "TO_NUST" },
      b: { direction: "FROM_NUST" },
    });
    await book(d.seeker, d.sTrip, d.pa, d.aTrip);
    await book(d.seeker, d.sTrip, d.pb, d.bTrip);
    expect(await tdb.prisma.match.count({ where: { status: "CONFIRMED" } })).toBe(2);
  });

  it("only one of two providers can confirm the same seeker at the same moment", async () => {
    const { seeker, pa, pb, sTrip, aTrip, bTrip } = await twoProviders({});
    await requestMatch(tdb.prisma, seeker, sTrip, aTrip);
    await requestMatch(tdb.prisma, seeker, sTrip, bTrip);
    const mA = await matchFor(seeker.id, pa.id);
    const mB = await matchFor(seeker.id, pb.id);
    const runs = await Promise.allSettled([
      respondToMatch(tdb.prisma, pa, mA.id, "ACCEPT"),
      respondToMatch(tdb.prisma, pb, mB.id, "ACCEPT"),
    ]);
    expect(runs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await tdb.prisma.match.count({ where: { status: "CONFIRMED" } })).toBe(1);
    // Exactly one seat was taken, and only on the winning ride.
    expect((await seatsOf(aTrip))! + (await seatsOf(bTrip))!).toBe(3);
  });

  it("applies when the seeker is the one who accepts", async () => {
    const { seeker, pa, pb, sTrip, aTrip, bTrip } = await twoProviders({});
    await book(seeker, sTrip, pa, aTrip);
    // Bina asks first (this is refused because the seeker is booked), so build the situation the other way:
    await tdb.reset();
    const d = await twoProviders({});
    await requestMatch(tdb.prisma, d.pb, d.bTrip, d.sTrip); // Bina asks Sara
    await requestMatch(tdb.prisma, d.pa, d.aTrip, d.sTrip); // Alice asks Sara
    const mA = await matchFor(d.seeker.id, d.pa.id);
    const mB = await matchFor(d.seeker.id, d.pb.id);
    await respondToMatch(tdb.prisma, d.seeker, mA.id, "ACCEPT");
    const err = await failure(respondToMatch(tdb.prisma, d.seeker, mB.id, "ACCEPT"));
    expect(err).toMatchObject({ status: 409, code: "SEEKER_BOOKED" });
    expect(err.message).toMatch(/Withdraw it first/);
    void [seeker, pa, pb, sTrip, aTrip, bTrip];
  });

  it("stops an administrator pairing a booked seeker for the same days", async () => {
    const { seeker, pa, pb, sTrip, aTrip, bTrip } = await twoProviders({});
    const adminRow = await student("admin.bscs24seecs@seecs.edu.pk", { role: "ADMIN" });
    await book(seeker, sTrip, pa, aTrip);
    const err = await failure(
      sendAdminRequest(tdb.prisma, { id: adminRow.id, role: "ADMIN" }, bTrip, sTrip),
    );
    expect(err).toMatchObject({ status: 409, code: "SEEKER_BOOKED" });
    void pb;
  });

  it("never limits providers: one ride can carry several passengers", async () => {
    const provider = await student("alice.bscs24seecs@seecs.edu.pk");
    const pTrip = await trip(provider, {
      role: "OFFER",
      days: WEEK,
      vehicle: { seats: 2 },
    });
    for (const e of ["s1", "s2"]) {
      const s = await student(`${e}.bscs24seecs@seecs.edu.pk`);
      await book(s, await trip(s, { role: "FIND", days: WEEK }), provider, pTrip);
    }
    expect(await seatsOf(pTrip)).toBe(0);
  });
});

describe("the withdrawal email", () => {
  it("escapes the student's name and falls back to a plain notice without one", () => {
    const named = buildMatchEmail(
      "CANCELLED",
      "Alice",
      "https://x.org",
      "<b>Eve</b> & co",
    );
    expect(named.html).not.toContain("<b>Eve</b>");
    expect(named.html).toContain("&#60;b&#62;Eve");
    expect(named.text).toContain("<b>Eve</b> & co has withdrawn");
    expect(buildMatchEmail("CANCELLED", "Alice", "https://x.org").text).toContain(
      "One of your carpool matches was cancelled",
    );
  });
});
