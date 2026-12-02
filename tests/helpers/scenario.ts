import { PLACES } from "../../prisma/seed-data";
import { locationsInputSchema } from "@/lib/trips/locations";
import { makeTripInputSchema } from "@/lib/trips/schedule";
import {
  createTrip,
  setTripLocations,
  setTripStatus,
  setTripVehicleAndFare,
} from "@/lib/trips/service";
import { makeVehicleFareSchema } from "@/lib/trips/vehicle-fare";
import type { TestDb } from "./test-db";

/**
 * Small builders for scenario tests: real students and real trips written through the same service
 * functions the app uses, so every rule (validation, database checks, matching) is exercised for real.
 */

export const tripSchema = makeTripInputSchema(() => new Date("2026-10-10T08:00:00Z"));

export type Actor = { id: string; mode: "OFFER" | "FIND" | "EITHER" };

export async function seedPlaces(tdb: TestDb) {
  await tdb.prisma.place.createMany({
    data: PLACES.map((p) => ({
      code: p.code,
      kind: p.kind,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      verified: p.verified,
    })),
    skipDuplicates: true,
  });
}

export async function makeStudent(
  tdb: TestDb,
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
  return { id: s.id, mode: s.mode as Actor["mode"] };
}

export type TripSpec = {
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
  seats?: number;
  event?: { name: string; date: string };
  activate?: boolean;
};

/** Creates a complete trip (schedule, places, vehicle and fare) and, by default, activates it. */
export async function makeTrip(
  tdb: TestDb,
  actor: Actor,
  spec: TripSpec,
): Promise<string> {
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
            seats: spec.seats ?? 2,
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
