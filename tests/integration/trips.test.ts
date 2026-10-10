import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { formStateFromTrip, emptyFormState, stateToPayload } from "@/lib/trips/form";
import { makeTripInputSchema, type NormalizedTrip } from "@/lib/trips/schedule";
import {
  MAX_TRIPS_PER_STUDENT,
  createTrip,
  deleteTrip,
  getOwnedTrip,
  listTrips,
  updateTrip,
} from "@/lib/trips/service";
import { createTestDb, type TestDb } from "../helpers/test-db";

const schema = makeTripInputSchema(() => new Date("2026-10-10T08:00:00Z"));
let tdb: TestDb;
let alice: { id: string; mode: "OFFER" | "FIND" | "EITHER" | null };
let bob: { id: string; mode: "OFFER" | "FIND" | "EITHER" | null };

const student = (email: string, mode: "OFFER" | "FIND" | "EITHER" | null) =>
  tdb.prisma.student.create({
    data: {
      email,
      name: "T S",
      departmentCode: "SEECS",
      batch: 2024,
      degreeLevel: "BACHELORS",
      gender: "FEMALE",
      emailVerifiedAt: new Date(),
      mode,
    },
  });

const regular = (
  over: Partial<NormalizedTrip> & { schedule?: unknown[] } = {},
): NormalizedTrip =>
  schema.parse({
    role: "OFFER",
    tripType: "REGULAR",
    direction: "BOTH",
    schedule: [
      { day: "MON", going: "08:00", leaving: "16:00" },
      { day: "WED", going: "09:00", leaving: "15:30", goingFlex: "ANY" },
    ],
    ...over,
  });

const concert = (): NormalizedTrip =>
  schema.parse({
    role: "FIND",
    tripType: "ONE_TIME",
    direction: "FROM_NUST",
    event: {
      name: "NUST Concert",
      date: "2026-10-15",
      leaving: "20:00",
      leavingFlex: 20,
    },
  });

beforeAll(async () => {
  tdb = await createTestDb();
}, 60_000);
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
  alice = await student("alice.bscs24seecs@seecs.edu.pk", "EITHER");
  bob = await student("bob.bscs24seecs@seecs.edu.pk", "OFFER");
});

describe("createTrip", () => {
  it("saves a regular trip as a DRAFT with one schedule row per day", async () => {
    const t = await createTrip(tdb.prisma, alice, regular());
    expect(t).toMatchObject({
      status: "DRAFT",
      role: "OFFER",
      tripType: "REGULAR",
      direction: "BOTH",
      eventName: null,
    });
    expect(t.schedule.map((s) => s.day).sort()).toEqual(["MON", "WED"]);
    const wed = t.schedule.find((s) => s.day === "WED");
    expect(wed).toMatchObject({
      goingMinutes: 540,
      leavingMinutes: 930,
      goingFlexMinutes: null,
      leavingFlexMinutes: 20,
    });
    expect(t.fareMin).toBeNull();
    expect(t.vehicleType).toBeNull();
  });

  it("saves the plan's concert event with a date and a day-less slot", async () => {
    const t = await createTrip(tdb.prisma, alice, concert());
    expect(t.tripType).toBe("ONE_TIME");
    expect(t.eventName).toBe("NUST Concert");
    expect(t.eventDate?.toISOString().slice(0, 10)).toBe("2026-10-15");
    expect(t.schedule).toHaveLength(1);
    expect(t.schedule[0]).toMatchObject({
      day: null,
      leavingMinutes: 1200,
      leavingFlexMinutes: 20,
      goingMinutes: null,
    });
  });

  it("requires the student to have chosen Offer/Find/Either", async () => {
    const nomode = await student("n.bscs24seecs@seecs.edu.pk", null);
    await expect(createTrip(tdb.prisma, nomode, regular())).rejects.toMatchObject({
      code: "MODE_REQUIRED",
      status: 409,
    });
  });

  it("only allows the side the student chose (Either allows both)", async () => {
    await expect(createTrip(tdb.prisma, bob, concert())).rejects.toMatchObject({
      code: "ROLE_NOT_ALLOWED",
    }); // bob only offers
    await expect(createTrip(tdb.prisma, bob, regular())).resolves.toBeTruthy();
    await expect(createTrip(tdb.prisma, alice, concert())).resolves.toBeTruthy();
    await expect(createTrip(tdb.prisma, alice, regular())).resolves.toBeTruthy();
  });

  it("caps trips per student", async () => {
    for (let i = 0; i < MAX_TRIPS_PER_STUDENT; i++)
      await createTrip(tdb.prisma, alice, regular());
    await expect(createTrip(tdb.prisma, alice, regular())).rejects.toMatchObject({
      code: "TOO_MANY_TRIPS",
    });
    await expect(createTrip(tdb.prisma, bob, regular())).resolves.toBeTruthy(); // others unaffected
  });
});

describe("ownership", () => {
  it("hides other students' trips as 'not found' for read, update and delete", async () => {
    const t = await createTrip(tdb.prisma, alice, regular());
    await expect(getOwnedTrip(tdb.prisma, bob.id, t.id)).rejects.toMatchObject({
      code: "TRIP_NOT_FOUND",
      status: 404,
    });
    await expect(updateTrip(tdb.prisma, bob, t.id, regular())).rejects.toMatchObject({
      code: "TRIP_NOT_FOUND",
    });
    await expect(deleteTrip(tdb.prisma, bob.id, t.id)).rejects.toMatchObject({
      code: "TRIP_NOT_FOUND",
    });
    expect(await tdb.prisma.trip.count()).toBe(1);
  });

  it("lists only the caller's trips, newest first", async () => {
    const a1 = await createTrip(tdb.prisma, alice, regular());
    await new Promise((r) => setTimeout(r, 15));
    const a2 = await createTrip(tdb.prisma, alice, concert());
    await createTrip(tdb.prisma, bob, regular());
    expect((await listTrips(tdb.prisma, alice.id)).map((t) => t.id)).toEqual([
      a2.id,
      a1.id,
    ]);
  });
});

describe("updateTrip", () => {
  it("replaces the whole schedule", async () => {
    const t = await createTrip(tdb.prisma, alice, regular());
    const updated = await updateTrip(
      tdb.prisma,
      alice,
      t.id,
      regular({
        direction: "TO_NUST",
        schedule: [{ day: "FRI", going: "09:00" }],
      } as never),
    );
    expect(updated.direction).toBe("TO_NUST");
    expect(updated.schedule.map((s) => s.day)).toEqual(["FRI"]);
    expect(await tdb.prisma.scheduleSlot.count({ where: { tripId: t.id } })).toBe(1);
  });

  it("converts a regular trip to an event (and back) without leaving stale data", async () => {
    const t = await createTrip(tdb.prisma, alice, regular());
    const asEvent = await updateTrip(tdb.prisma, alice, t.id, {
      ...concert(),
      role: "OFFER",
    });
    expect(asEvent).toMatchObject({ tripType: "ONE_TIME", eventName: "NUST Concert" });
    expect(asEvent.schedule.map((s) => s.day)).toEqual([null]);
    const back = await updateTrip(tdb.prisma, alice, t.id, regular());
    expect(back).toMatchObject({ tripType: "REGULAR", eventName: null, eventDate: null });
    expect(back.schedule).toHaveLength(2);
  });

  it("lets a draft switch role and clears the other role's fields", async () => {
    const t = await createTrip(tdb.prisma, alice, regular());
    const switched = await updateTrip(tdb.prisma, alice, t.id, regular({ role: "FIND" }));
    expect(switched.role).toBe("FIND");
    expect(switched.vehicleType).toBeNull();
  });

  it("locks the role once a trip is live", async () => {
    const t = await createTrip(tdb.prisma, alice, regular());
    await tdb.prisma.trip.update({
      where: { id: t.id },
      data: {
        status: "ACTIVE",
        vehicleType: "CAR",
        totalSeats: 2,
        seatsAvailable: 2,
        fareMin: 400,
        fareMax: 500,
      },
    });
    await expect(
      updateTrip(tdb.prisma, alice, t.id, regular({ role: "FIND" })),
    ).rejects.toMatchObject({ code: "ROLE_LOCKED" });
    await expect(updateTrip(tdb.prisma, alice, t.id, regular())).resolves.toBeTruthy(); // same role is fine
  });

  it("does not let Bob-mode students switch to a side they didn't choose", async () => {
    const t = await createTrip(tdb.prisma, bob, regular());
    await expect(
      updateTrip(tdb.prisma, bob, t.id, regular({ role: "FIND" })),
    ).rejects.toMatchObject({ code: "ROLE_NOT_ALLOWED" });
  });
});

describe("deleteTrip", () => {
  it("removes the trip and its schedule", async () => {
    const t = await createTrip(tdb.prisma, alice, regular());
    await deleteTrip(tdb.prisma, alice.id, t.id);
    expect(await tdb.prisma.trip.count()).toBe(0);
    expect(await tdb.prisma.scheduleSlot.count()).toBe(0);
  });
});

describe("form state round trip", () => {
  it("rebuilds the form from a saved regular trip and produces an equivalent payload", async () => {
    const saved = await createTrip(tdb.prisma, alice, regular());
    const state = formStateFromTrip(saved);
    expect(state.days.MON).toMatchObject({
      on: true,
      going: "08:00",
      leaving: "16:00",
      goingFlex: 20,
    });
    expect(state.days.WED).toMatchObject({
      on: true,
      going: "09:00",
      leaving: "15:30",
      goingFlex: "ANY",
    });
    expect(state.days.TUE.on).toBe(false);
    expect(schema.parse(stateToPayload(state))).toEqual(regular());
  });

  it("rebuilds an event trip including its date", async () => {
    const state = formStateFromTrip(await createTrip(tdb.prisma, alice, concert()));
    expect(state.event).toMatchObject({
      name: "NUST Concert",
      date: "2026-10-15",
      leaving: "20:00",
      leavingFlex: 20,
    });
    expect(schema.parse(stateToPayload(state))).toEqual(concert());
  });

  it("drops times for a direction the trip does not use", () => {
    const s = emptyFormState("OFFER");
    s.direction = "TO_NUST";
    s.days.MON = {
      on: true,
      going: "08:00",
      leaving: "16:00",
      goingFlex: 20,
      leavingFlex: 20,
    };
    expect(schema.safeParse(stateToPayload(s)).success).toBe(true);
  });
});
