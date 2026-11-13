import type { PrismaClient } from "@/generated/prisma/client";
import { TripError } from "@/lib/trips/service";
import { eventHasPassed, toMatchTrip, type MatchRow } from "./adapter";
import { buildCard, splitFeed, type AnonymousCard } from "./cards";
import { matchAgainst } from "./pair";

/** What a trip row needs for matching: its student's public facts, schedule and places. */
export const matchInclude = {
  student: {
    select: {
      gender: true,
      accountStatus: true,
      emailVerifiedAt: true,
      departmentCode: true,
      batch: true,
      degreeLevel: true,
      department: { select: { name: true } },
    },
  },
  schedule: true,
  locations: {
    include: {
      place: { select: { code: true, kind: true, lat: true, lng: true, name: true } },
    },
  },
} as const;

/** The most candidates loaded for one trip. The campus is small; this is a safety bound. */
const MAX_CANDIDATES = 500;
/** Relationships in these states hide the other student from the feed. */
const HIDDEN_STATUSES = ["DECLINED", "CANCELLED"] as const;

export type FeedState = "READY" | "NOT_ACTIVE" | "INCOMPLETE" | "ENDED";

export type MatchFeed = {
  tripId: string;
  state: FeedState;
  suggested: AnonymousCard[];
  others: AnonymousCard[];
  /** How many students matched in total before the lists were trimmed. */
  total: number;
};

/**
 * The matches for one of the student's own trips, as anonymous cards.
 *
 * Candidates are narrowed in SQL first (active accounts and trips, the other side, the SAME GENDER,
 * seats, overlapping fares, same trip type and event date), then the engine scores each one. Nothing
 * from the other student's row reaches the result except through `buildCard`.
 */
export async function findMatchFeed(
  db: PrismaClient,
  studentId: string,
  tripId: string,
  now: Date = new Date(),
): Promise<MatchFeed> {
  const subjectRow = await db.trip.findFirst({
    where: { id: tripId, studentId },
    include: matchInclude,
  });
  if (!subjectRow) throw new TripError(404, "TRIP_NOT_FOUND", "Trip not found.");

  const empty = (state: FeedState): MatchFeed => ({
    tripId,
    state,
    suggested: [],
    others: [],
    total: 0,
  });
  if (subjectRow.status !== "ACTIVE") return empty("NOT_ACTIVE");
  if (subjectRow.tripType === "ONE_TIME" && eventHasPassed(subjectRow.eventDate, now))
    return empty("ENDED");
  const subject = toMatchTrip(subjectRow as MatchRow, now);
  if (!subject) return empty("INCOMPLETE");

  const opposite = subjectRow.role === "OFFER" ? "FIND" : "OFFER";
  const rows = await db.trip.findMany({
    where: {
      status: "ACTIVE",
      role: opposite,
      studentId: { not: studentId },
      tripType: subjectRow.tripType,
      ...(subjectRow.tripType === "ONE_TIME" ? { eventDate: subjectRow.eventDate } : {}),
      student: {
        accountStatus: "ACTIVE",
        emailVerifiedAt: { not: null },
        gender: subjectRow.student.gender,
      },
      ...(opposite === "OFFER" ? { seatsAvailable: { gt: 0 } } : {}),
      fareMin: { lte: subject.fareMax },
      fareMax: { gte: subject.fareMin },
    },
    include: matchInclude,
    take: MAX_CANDIDATES,
  });

  const byId = new Map<string, MatchRow>();
  const candidates = [];
  for (const row of rows) {
    const trip = toMatchTrip(row as MatchRow, now);
    if (trip) {
      candidates.push(trip);
      byId.set(row.id, row as MatchRow);
    }
  }

  // Existing requests between this trip and each candidate (Part 10 creates them).
  const existing = await db.match.findMany({
    where: { OR: [{ providerTripId: tripId }, { seekerTripId: tripId }] },
    select: { providerTripId: true, seekerTripId: true, status: true },
  });
  const statusFor = new Map<string, string>();
  for (const m of existing)
    statusFor.set(
      m.providerTripId === tripId ? m.seekerTripId : m.providerTripId,
      m.status,
    );

  const sectors = await db.place.findMany({
    where: { kind: "SECTOR" },
    select: { name: true, lat: true, lng: true },
  });

  const cards: AnonymousCard[] = [];
  for (const { trip, result } of matchAgainst(subject, candidates)) {
    const status = statusFor.get(trip.id) ?? null;
    if (status && (HIDDEN_STATUSES as readonly string[]).includes(status)) continue;
    cards.push(buildCard(byId.get(trip.id)!, result, sectors, status));
  }

  const { suggested, others } = splitFeed(cards);
  return { tripId, state: "READY", suggested, others, total: cards.length };
}
