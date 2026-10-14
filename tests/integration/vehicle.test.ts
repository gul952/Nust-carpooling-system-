import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PLACES } from "../../prisma/seed-data";
import { locationsInputSchema } from "@/lib/trips/locations";
import { tripMissingSteps } from "@/lib/trips/completeness";
import { makeTripInputSchema } from "@/lib/trips/schedule";
import {
  createTrip,
  getOwnedTrip,
  setTripLocations,
  setTripStatus,
  setTripVehicleAndFare,
  updateTrip,
} from "@/lib/trips/service";
import { makeVehicleFareSchema } from "@/lib/trips/vehicle-fare";
import { createTestDb, type TestDb } from "../helpers/test-db";

const tripSchema = makeTripInputSchema(() => new Date("2026-10-10T08:00:00Z"));
const offerFare = makeVehicleFareSchema("OFFER");
const findFare = makeVehicleFareSchema("FIND");
let tdb: TestDb;
type Actor = { id: string; mode: "EITHER" };
let alice: Actor;
let bob: Actor;

const week = (role: "OFFER" | "FIND" = "OFFER") =>
  tripSchema.parse({
    role,
    tripType: "REGULAR",
    direction: "TO_NUST",
    schedule: [{ day: "MON", going: "08:00" }],
  });
const locations = () =>
  locationsInputSchema.parse({
    home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 2000 },
    campus: { anywhere: true },
  });
const car = (seats = 2) =>
  offerFare.parse({ vehicleType: "CAR", seats, fareMin: 400, fareMax: 500 });
const seeker = () =>
  findFare.parse({ vehiclePreference: "EITHER", fareMin: 350, fareMax: 450 });

/** A trip with schedule, locations, and vehicle/fare, ready to activate. */
async function completeTrip(actor: Actor, role: "OFFER" | "FIND" = "OFFER") {
  const t = await createTrip(tdb.prisma, actor, week(role));
  await setTripLocations(tdb.prisma, actor.id, t.id, locations());
  await setTripVehicleAndFare(
    tdb.prisma,
    actor.id,
    t.id,
    role === "OFFER" ? car() : seeker(),
  );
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
  const mk = (email: string) =>
    tdb.prisma.student.create({
      data: {
        email,
        name: "T S",
        departmentCode: "SEECS",
        batch: 2024,
        degreeLevel: "BACHELORS",
        gender: "FEMALE",
        emailVerifiedAt: new Date(),
        mode: "EITHER",
      },
    });
  alice = { id: (await mk("alice.bscs24seecs@seecs.edu.pk")).id, mode: "EITHER" };
  bob = { id: (await mk("bob.bscs24seecs@seecs.edu.pk")).id, mode: "EITHER" };
});

describe("setTripVehicleAndFare", () => {
  it("saves a provider's vehicle, seats (all available) and private fare range", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    const saved = await setTripVehicleAndFare(tdb.prisma, alice.id, t.id, car(2));
    expect(saved).toMatchObject({
      vehicleType: "CAR",
      totalSeats: 2,
      seatsAvailable: 2,
      vehiclePreference: null,
      fareMin: 400,
      fareMax: 500,
    });
  });

  it("saves a seeker's preference and fare with no seats", async () => {
    const t = await createTrip(tdb.prisma, alice, week("FIND"));
    const saved = await setTripVehicleAndFare(tdb.prisma, alice.id, t.id, seeker());
    expect(saved).toMatchObject({
      vehiclePreference: "EITHER",
      vehicleType: null,
      totalSeats: null,
      seatsAvailable: null,
      fareMin: 350,
      fareMax: 450,
    });
  });

  it("supports a motorbike with exactly one seat", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    const bike = offerFare.parse({
      vehicleType: "MOTORBIKE",
      seats: 1,
      fareMin: 200,
      fareMax: 300,
    });
    expect(await setTripVehicleAndFare(tdb.prisma, alice.id, t.id, bike)).toMatchObject({
      vehicleType: "MOTORBIKE",
      totalSeats: 1,
      seatsAvailable: 1,
    });
  });

  it("refuses details that belong to the other side of a trip", async () => {
    const offerTrip = await createTrip(tdb.prisma, alice, week("OFFER"));
    await expect(
      setTripVehicleAndFare(tdb.prisma, alice.id, offerTrip.id, seeker()),
    ).rejects.toMatchObject({ code: "WRONG_SIDE" });
    const findTrip = await createTrip(tdb.prisma, alice, week("FIND"));
    await expect(
      setTripVehicleAndFare(tdb.prisma, alice.id, findTrip.id, car()),
    ).rejects.toMatchObject({ code: "WRONG_SIDE" });
  });

  it("hides other students' trips (404)", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    await expect(
      setTripVehicleAndFare(tdb.prisma, bob.id, t.id, car()),
    ).rejects.toMatchObject({ code: "TRIP_NOT_FOUND" });
  });

  it("can be changed later", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    await setTripVehicleAndFare(tdb.prisma, alice.id, t.id, car(2));
    const again = await setTripVehicleAndFare(
      tdb.prisma,
      alice.id,
      t.id,
      offerFare.parse({ vehicleType: "CAR", seats: 4, fareMin: 450, fareMax: 600 }),
    );
    expect(again).toMatchObject({
      totalSeats: 4,
      seatsAvailable: 4,
      fareMin: 450,
      fareMax: 600,
    });
  });
});

describe("seat tracking against confirmed passengers", () => {
  async function confirm(providerTripId: string, providerId: string, n: number) {
    for (let i = 0; i < n; i++) {
      const s = await tdb.prisma.student.create({
        data: {
          email: `p${i}.${Math.random().toString(36).slice(2)}@seecs.edu.pk`,
          name: "P",
          departmentCode: "SEECS",
          batch: 2024,
          degreeLevel: "BACHELORS",
          gender: "FEMALE",
          emailVerifiedAt: new Date(),
          mode: "FIND",
        },
      });
      const st = await tdb.prisma.trip.create({
        data: {
          studentId: s.id,
          role: "FIND",
          tripType: "REGULAR",
          direction: "TO_NUST",
          status: "ACTIVE",
          vehiclePreference: "CAR",
          fareMin: 300,
          fareMax: 400,
        },
      });
      const now = new Date();
      await tdb.prisma.match.create({
        data: {
          providerTripId,
          seekerTripId: st.id,
          providerStudentId: providerId,
          seekerStudentId: s.id,
          score: 90,
          source: "SYSTEM_SUGGESTED",
          status: "CONFIRMED",
          providerAcceptedAt: now,
          seekerAcceptedAt: now,
        },
      });
    }
  }

  it("keeps seatsAvailable = total seats minus confirmed passengers when the seat count changes", async () => {
    const id = await completeTrip(alice);
    await confirm(id, alice.id, 1);
    const saved = await setTripVehicleAndFare(tdb.prisma, alice.id, id, car(3));
    expect(saved).toMatchObject({ totalSeats: 3, seatsAvailable: 2 });
  });

  it("allows seatsAvailable to reach 0 (the trip is full)", async () => {
    const id = await completeTrip(alice);
    await confirm(id, alice.id, 2);
    expect(await setTripVehicleAndFare(tdb.prisma, alice.id, id, car(2))).toMatchObject({
      totalSeats: 2,
      seatsAvailable: 0,
    });
  });

  it("refuses to offer fewer seats than there are confirmed passengers", async () => {
    const id = await completeTrip(alice);
    await confirm(id, alice.id, 2);
    await expect(
      setTripVehicleAndFare(tdb.prisma, alice.id, id, car(1)),
    ).rejects.toMatchObject({ code: "SEATS_IN_USE", status: 409 });
    expect((await getOwnedTrip(tdb.prisma, alice.id, id)).totalSeats).toBe(2); // unchanged
  });
});

describe("activation", () => {
  it("refuses to activate an incomplete draft and names what is missing", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    await expect(
      setTripStatus(tdb.prisma, alice.id, t.id, "ACTIVE"),
    ).rejects.toMatchObject({
      code: "INCOMPLETE",
      status: 422,
      message: "Finish these steps first: Locations, Vehicle and fare.",
    });
    await setTripLocations(tdb.prisma, alice.id, t.id, locations());
    await expect(
      setTripStatus(tdb.prisma, alice.id, t.id, "ACTIVE"),
    ).rejects.toMatchObject({ message: "Finish these steps first: Vehicle and fare." });
    expect((await getOwnedTrip(tdb.prisma, alice.id, t.id)).status).toBe("DRAFT");
  });

  it("activates a complete trip, for providers and for seekers", async () => {
    const offer = await completeTrip(alice, "OFFER");
    const find = await completeTrip(alice, "FIND");
    expect((await setTripStatus(tdb.prisma, alice.id, offer, "ACTIVE")).status).toBe(
      "ACTIVE",
    );
    expect((await setTripStatus(tdb.prisma, alice.id, find, "ACTIVE")).status).toBe(
      "ACTIVE",
    );
  });

  it("pauses and resumes a live trip, but a draft cannot be paused", async () => {
    const id = await completeTrip(alice);
    await expect(
      setTripStatus(tdb.prisma, alice.id, id, "INACTIVE"),
    ).rejects.toMatchObject({ code: "NOT_LIVE" });
    await setTripStatus(tdb.prisma, alice.id, id, "ACTIVE");
    expect((await setTripStatus(tdb.prisma, alice.id, id, "INACTIVE")).status).toBe(
      "INACTIVE",
    );
    expect((await setTripStatus(tdb.prisma, alice.id, id, "ACTIVE")).status).toBe(
      "ACTIVE",
    );
  });

  it("hides other students' trips (404)", async () => {
    const id = await completeTrip(alice);
    await expect(setTripStatus(tdb.prisma, bob.id, id, "ACTIVE")).rejects.toMatchObject({
      code: "TRIP_NOT_FOUND",
    });
  });

  it("is also guarded by the database: an incomplete trip cannot be forced ACTIVE", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    await expect(
      tdb.prisma.trip.update({ where: { id: t.id }, data: { status: "ACTIVE" } }),
    ).rejects.toThrow();
  });

  it("stays live while its schedule or locations are edited", async () => {
    const id = await completeTrip(alice);
    await setTripStatus(tdb.prisma, alice.id, id, "ACTIVE");
    await updateTrip(tdb.prisma, alice, id, week("OFFER"));
    await setTripLocations(tdb.prisma, alice.id, id, locations());
    const t = await getOwnedTrip(tdb.prisma, alice.id, id);
    expect(t.status).toBe("ACTIVE");
    expect(tripMissingSteps(t)).toEqual([]);
  });
});

describe("a draft that switches side starts its fare and vehicle again", () => {
  it("clears vehicle, seats and fare when the role changes", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    await setTripVehicleAndFare(tdb.prisma, alice.id, t.id, car());
    const switched = await updateTrip(tdb.prisma, alice, t.id, week("FIND"));
    expect(switched).toMatchObject({
      role: "FIND",
      vehicleType: null,
      totalSeats: null,
      seatsAvailable: null,
      vehiclePreference: null,
      fareMin: null,
      fareMax: null,
    });
  });
  it("keeps the fare when only the schedule changes", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    await setTripVehicleAndFare(tdb.prisma, alice.id, t.id, car());
    expect(await updateTrip(tdb.prisma, alice, t.id, week("OFFER"))).toMatchObject({
      fareMin: 400,
      vehicleType: "CAR",
    });
  });
});

describe("completeness reflects the saved trip", () => {
  it("goes from three missing steps to none as the wizard is completed", async () => {
    const t = await createTrip(tdb.prisma, alice, week("OFFER"));
    expect(tripMissingSteps(await getOwnedTrip(tdb.prisma, alice.id, t.id))).toEqual([
      "LOCATIONS",
      "VEHICLE_FARE",
    ]);
    await setTripLocations(tdb.prisma, alice.id, t.id, locations());
    expect(tripMissingSteps(await getOwnedTrip(tdb.prisma, alice.id, t.id))).toEqual([
      "VEHICLE_FARE",
    ]);
    await setTripVehicleAndFare(tdb.prisma, alice.id, t.id, car());
    expect(tripMissingSteps(await getOwnedTrip(tdb.prisma, alice.id, t.id))).toEqual([]);
  });
});
