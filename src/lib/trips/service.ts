import type { PrismaClient } from "@/generated/prisma/client";
import { AuthHttpError } from "@/lib/auth/http";
import { REVEAL_STATUSES } from "@/lib/matching/status";
import {
  LocationRuleError,
  buildLocationRows,
  type NormalizedLocations,
  type PlaceInfo,
} from "./locations";
import { STEP_LABEL, tripMissingSteps } from "./completeness";
import type { NormalizedTrip } from "./schedule";
import type { NormalizedVehicleFare } from "./vehicle-fare";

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
    include: { schedule: true, locations: true },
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
              // A provider's range and a seeker's range mean different things, so start again.
              fareMin: null,
              fareMax: null,
            }
          : {}),
        schedule: { deleteMany: {}, create: slotData(input.slots) },
      },
      include: { schedule: true },
    });
  });
}

/**
 * Deletes one of the student's own trips, with any request still open on it. A trip that has a
 * carpool both students agreed to cannot be deleted: that would silently cancel the other student's
 * ride and lose the seat. The carpool has to be withdrawn first (from Requests), which tells them.
 */
export async function deleteTrip(db: PrismaClient, studentId: string, tripId: string) {
  const agreed = { status: { in: [...REVEAL_STATUSES] } };
  const result = await db.trip.deleteMany({
    where: {
      id: tripId,
      studentId,
      NOT: {
        OR: [{ providerMatches: { some: agreed } }, { seekerMatches: { some: agreed } }],
      },
    },
  });
  if (result.count === 1) return;
  const exists = await db.trip.findFirst({
    where: { id: tripId, studentId },
    select: { id: true },
  });
  if (!exists) throw new TripError(404, "TRIP_NOT_FOUND", "Trip not found.");
  throw new TripError(
    409,
    "HAS_CARPOOL",
    "This trip has a confirmed carpool. Withdraw the carpool from Requests first, then you can delete the trip.",
  );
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

// ───────────── Vehicle, seats and fare ─────────────

/**
 * Saves the trip's vehicle (provider) or vehicle preference (seeker) and its private fare range.
 * Seats are tracked: seatsAvailable = totalSeats minus passengers already confirmed, and the seat
 * count can't drop below the number of confirmed passengers.
 */
export async function setTripVehicleAndFare(
  db: PrismaClient,
  studentId: string,
  tripId: string,
  input: NormalizedVehicleFare,
) {
  const trip = await getOwnedTrip(db, studentId, tripId);
  const offering = trip.role === "OFFER";
  if (
    offering !== (input.vehicleType !== null) ||
    offering === (input.vehiclePreference !== null)
  ) {
    throw new TripError(422, "WRONG_SIDE", "These details don't match this trip's side.");
  }

  let seatsAvailable: number | null = null;
  if (offering) {
    const confirmed = await db.match.count({
      where: { providerTripId: tripId, status: "CONFIRMED" },
    });
    if ((input.totalSeats ?? 0) < confirmed) {
      throw new TripError(
        409,
        "SEATS_IN_USE",
        `${confirmed} passenger${confirmed === 1 ? " is" : "s are"} already confirmed on this trip, so it needs at least ${confirmed} seat${confirmed === 1 ? "" : "s"}.`,
      );
    }
    seatsAvailable = (input.totalSeats ?? 0) - confirmed;
  }

  return db.trip.update({
    where: { id: tripId },
    data: {
      vehicleType: input.vehicleType,
      totalSeats: input.totalSeats,
      seatsAvailable,
      vehiclePreference: input.vehiclePreference,
      fareMin: input.fareMin,
      fareMax: input.fareMax,
    },
  });
}

// ───────────── Activation ─────────────

/**
 * Makes a trip matchable (ACTIVE) or pauses it (INACTIVE). A draft can only become ACTIVE once every
 * wizard step is done; the database independently refuses an ACTIVE trip without fare and vehicle.
 */
export async function setTripStatus(
  db: PrismaClient,
  studentId: string,
  tripId: string,
  target: "ACTIVE" | "INACTIVE",
) {
  const trip = await getOwnedTrip(db, studentId, tripId);
  if (target === "ACTIVE") {
    const missing = tripMissingSteps(trip);
    if (missing.length > 0) {
      throw new TripError(
        422,
        "INCOMPLETE",
        `Finish these steps first: ${missing.map((m) => STEP_LABEL[m]).join(", ")}.`,
      );
    }
  } else if (trip.status === "DRAFT") {
    throw new TripError(
      409,
      "NOT_LIVE",
      "This trip is still a draft, so there is nothing to pause.",
    );
  }
  return db.trip.update({ where: { id: tripId }, data: { status: target } });
}
