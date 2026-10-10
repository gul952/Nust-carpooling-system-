import type { PrismaClient } from "@/generated/prisma/client";
import { AuthHttpError } from "@/lib/auth/http";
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
    include: { schedule: true },
  });
}

/** Replaces the trip's basics and schedule atomically (one nested Prisma write). */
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
  return db.trip.update({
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
}

export async function deleteTrip(db: PrismaClient, studentId: string, tripId: string) {
  const result = await db.trip.deleteMany({ where: { id: tripId, studentId } });
  if (result.count === 0) throw new TripError(404, "TRIP_NOT_FOUND", "Trip not found.");
}
