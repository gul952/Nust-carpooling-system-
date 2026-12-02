import type { PrismaClient } from "@/generated/prisma/client";
import { modeAllows } from "@/lib/profile/mode";
import { attachPriorities, getPrefs } from "@/lib/profile/prefs-db";
import { TripError } from "@/lib/trips/service";
import { eventHasPassed, toMatchTrip, type MatchRow } from "./adapter";
import { buildCard, splitFeed, type AnonymousCard } from "./cards";
import { expireStaleRequests } from "./expiry";
import { matchAgainst } from "./pair";
import { loadSectors } from "./sectors";
import { TUNING } from "./tuning";

/** What a trip row needs for matching: its student's public facts, schedule and places. */
export const matchInclude = {
  student: {
    select: {
      gender: true,
      accountStatus: true,
      emailVerifiedAt: true,
      mode: true,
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
 * a profile that still offers that side, seats, overlapping fares, same trip type and event date),
 * then the engine scores each one. Nothing from the other student's row reaches the result except
 * through `buildCard`.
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
  // A trip on a side the student's profile no longer offers is switched off, like a paused one.
  if (!modeAllows(subjectRow.student.mode, subjectRow.role)) return empty("NOT_ACTIVE");
  if (subjectRow.tripType === "ONE_TIME" && eventHasPassed(subjectRow.eventDate, now))
    return empty("ENDED");
  await attachPriorities(db, [subjectRow]);
  const subject = toMatchTrip(subjectRow as MatchRow, now);
  if (!subject) return empty("INCOMPLETE");

  // Requests nobody answered within the limit are dropped first, so those pairs show as free again.
  await expireStaleRequests(db, studentId, now);

  const opposite = subjectRow.role === "OFFER" ? "FIND" : "OFFER";
  // Three independent reads: the candidates, the requests already made with this trip, and the
  // (cached) sector names. They run together, so the page waits for the slowest, not for the sum.
  const [rows, existing, sectors, prefs] = await Promise.all([
    db.trip.findMany({
      where: {
        status: "ACTIVE",
        role: opposite,
        studentId: { not: studentId },
        tripType: subjectRow.tripType,
        ...(subjectRow.tripType === "ONE_TIME"
          ? { eventDate: subjectRow.eventDate }
          : {}),
        student: {
          accountStatus: "ACTIVE",
          emailVerifiedAt: { not: null },
          gender: subjectRow.student.gender,
          // Students who closed this side in their profile are not found on it.
          OR: [{ mode: null }, { mode: { in: ["EITHER", opposite] } }],
        },
        ...(opposite === "OFFER" ? { seatsAvailable: { gt: 0 } } : {}),
        fareMin: { lte: subject.fareMax + TUNING.fareToleranceRs },
        fareMax: { gte: subject.fareMin - TUNING.fareToleranceRs },
      },
      include: matchInclude,
      take: MAX_CANDIDATES,
    }),
    // Existing requests between this trip and each candidate (Part 10 creates them).
    db.match.findMany({
      where: { OR: [{ providerTripId: tripId }, { seekerTripId: tripId }] },
      select: { providerTripId: true, seekerTripId: true, status: true },
    }),
    loadSectors(db),
    getPrefs(db, studentId),
  ]);

  await attachPriorities(db, rows);
  const byId = new Map<string, MatchRow>();
  const candidates = [];
  for (const row of rows) {
    const trip = toMatchTrip(row as MatchRow, now);
    if (trip) {
      candidates.push(trip);
      byId.set(row.id, row as MatchRow);
    }
  }

  const statusFor = new Map<string, string>();
  for (const m of existing)
    statusFor.set(
      m.providerTripId === tripId ? m.seekerTripId : m.providerTripId,
      m.status,
    );

  const cards: AnonymousCard[] = [];
  for (const { trip, result } of matchAgainst(subject, candidates)) {
    const status = statusFor.get(trip.id) ?? null;
    if (status && (HIDDEN_STATUSES as readonly string[]).includes(status)) continue;
    const row = byId.get(trip.id)!;
    const card = buildCard(row, result, sectors, status);
    // "New": nothing is new before the first visit, and a pair already in a request is not new.
    const changed = (row as unknown as { updatedAt: Date }).updatedAt;
    card.isNew = !!prefs.matchesSeenAt && !status && changed > prefs.matchesSeenAt;
    cards.push(card);
  }

  const { suggested, others } = splitFeed(cards);
  return { tripId, state: "READY", suggested, others, total: cards.length };
}
