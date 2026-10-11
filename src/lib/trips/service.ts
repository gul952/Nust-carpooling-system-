import type { PrismaClient } from "@/generated/prisma/client";
import { AuthHttpError } from "@/lib/auth/http";
import {
  LocationRuleError,
  buildLocationRows,
  type NormalizedLocations,
  type PlaceInfo,
} from "./locations";
import type { NormalizedTrip } from "./schedule";

export const MAX_TRIPS_PER_STUDENT = 10;

export class TripError extends AuthHttpError {}

type Actor = { id: string; mode: "OFFER" | "FIND" | "EITHER" | null };

/** A student can only create trips on the side(s) they chose in their profile. */
function assertRoleAllowed(mode: Actor["mode"], role: NormalizedTrip["role"]) {
  if (!mode) {
    throw new TripError(
      409,
      "MODE_REQUIRED",
      "Choose whether you offer or find rides first.",
    );
  }
  if (mode !== "EITHER" && mode !== role) {
    throw new TripError(
      409,
      "ROLE_NOT_ALLOWED",
      mode === "OFFER"
        ? "Your profile is set to offering rides. Change it to 'Either' to also request rides."
        : "Your profile is set to finding rides. Change it to 'Either' to also offer rides.",
    );
  }
}

const eventDateValue = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`) : null);

const slotData = (slots: NormalizedTrip["slots"]) =>
  slots.map((s) => ({
    day: s.day,
    goingMinutes: s.goingMinutes,
    leavingMinutes: s.leavingMinutes,
    goingFlexMinutes: s.goingFlexMinutes,
    leavingFlexMinutes: s.leavingFlexMinutes,
  }));

/** Creates a DRAFT trip with its schedule. Later wizard steps add locations, vehicle and fare. */
export async function createTrip(db: PrismaClient, actor: Actor, input: NormalizedTrip) {
  assertRoleAllowed(actor.mode, input.role);
  const count = await db.trip.count({ where: { studentId: actor.id } });
  if (count >= MAX_TRIPS_PER_STUDENT) {
    throw new TripError(
      409,
      "TOO_MANY_TRIPS",
      `You can have up to ${MAX_TRIPS_PER_STUDENT} trips. Delete one first.`,
    );
  }
  return db.trip.create({
    data: {
      studentId: actor.id,
      role: input.role,
      tripType: input.tripType,
      direction: input.direction,
      status: "DRAFT",
      eventName: input.eventName,
      eventDate: eventDateValue(input.eventDate),
      schedule: { create: slotData(input.slots) },
    },
    include: { schedule: true },
  });
}

/** Another student's trip and a missing trip look identical (404): no existence leak. */
export async function getOwnedTrip(db: PrismaClient, studentId: string, tripId: string) {
  const trip = await db.trip.findFirst({
    where: { id: tripId, studentId },
    include: { schedule: true },
  });
  if (!trip) throw new TripError(404, "TRIP_NOT_FOUND", "Trip not found.");
  return trip;
}

export function listTrips(db: PrismaClient, studentId: string) {
  return db.trip.findMany({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    include: {
      schedule: true,
      locations: { include: { place: { select: { name: true } } } },
    },
  });
}

/** Replaces the trip's basics and schedule atomically, keeping saved locations meaningful. */
export async function updateTrip(
  db: PrismaClient,
  actor: Actor,
  tripId: string,
  input: NormalizedTrip,
) {
  assertRoleAllowed(actor.mode, input.role);
  const existing = await getOwnedTrip(db, actor.id, tripId);
  const roleChanged = existing.role !== input.role;
  if (roleChanged && existing.status !== "DRAFT") {
    throw new TripError(
      409,
      "ROLE_LOCKED",
      "A live trip can't switch between offering and requesting. Create a new trip.",
    );
  }
  // Home/campus sides map to PICKUP/DROPOFF by direction (see locationRoles). Switching between
  // "leaving NUST" and the other directions flips which role means home, so swap saved locations.
  const flipsLocationRoles =
    (existing.direction === "FROM_NUST") !== (input.direction === "FROM_NUST");

  return db.$transaction(async (tx) => {
    if (flipsLocationRoles) {
      await tx.$executeRaw`UPDATE "TripLocation"
        SET "role" = (CASE "role" WHEN 'PICKUP' THEN 'DROPOFF' ELSE 'PICKUP' END)::"LocationRole"
        WHERE "tripId" = ${tripId}`;
    }
    return tx.trip.update({
      where: { id: tripId },
      data: {
        role: input.role,
        tripType: input.tripType,
        direction: input.direction,
        eventName: input.eventName,
        eventDate: eventDateValue(input.eventDate),
        // Fields of the previous role must not survive a role change.
        ...(roleChanged
          ? {
              vehicleType: null,
              totalSeats: null,
              seatsAvailable: null,
              vehiclePreference: null,
            }
          : {}),
        schedule: { deleteMany: {}, create: slotData(input.slots) },
      },
      include: { schedule: true },
    });
  });
}

export async function deleteTrip(db: PrismaClient, studentId: string, tripId: string) {
  const result = await db.trip.deleteMany({ where: { id: tripId, studentId } });
  if (result.count === 0) throw new TripError(404, "TRIP_NOT_FOUND", "Trip not found.");
}

// ───────────── Locations ─────────────

/** All seeded places for the pickers (sectors, gates, departments, landmarks). */
export function listPlaces(db: PrismaClient) {
  return db.place.findMany({
    orderBy: [{ kind: "asc" }, { name: "asc" }],
    select: { id: true, code: true, kind: true, name: true, lat: true, lng: true },
  });
}

/** Replaces all of a trip's locations atomically. */
export async function setTripLocations(
  db: PrismaClient,
  studentId: string,
  tripId: string,
  input: NormalizedLocations,
) {
  const trip = await getOwnedTrip(db, studentId, tripId);
  const codes = [
    ...(input.home.anchor?.kind === "SECTOR" ? [input.home.anchor.placeCode] : []),
    ...input.home.regionCodes,
    ...input.campus.placeCodes,
  ];
  const places = await db.place.findMany({
    where: { code: { in: codes } },
    select: { id: true, code: true, kind: true, name: true },
  });
  const byCode = new Map<string, PlaceInfo>(places.map((p) => [p.code, p]));

  let rows;
  try {
    rows = buildLocationRows(trip.direction, input, byCode);
  } catch (err) {
    if (err instanceof LocationRuleError)
      throw new TripError(422, "INVALID_LOCATION", err.message);
    throw err;
  }
  await db.$transaction([
    db.tripLocation.deleteMany({ where: { tripId } }),
    db.tripLocation.createMany({ data: rows.map((r) => ({ ...r, tripId })) }),
  ]);
}

export async function getTripLocations(
  db: PrismaClient,
  studentId: string,
  tripId: string,
) {
  await getOwnedTrip(db, studentId, tripId);
  return db.tripLocation.findMany({
    where: { tripId },
    orderBy: [{ isPrimary: "desc" }, { id: "asc" }],
    include: { place: { select: { code: true, name: true } } },
  });
}
