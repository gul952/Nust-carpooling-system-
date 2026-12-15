import type { PrismaClient } from "@/generated/prisma/client";
import { expireStaleRequests } from "./expiry";
import { describeSchedule } from "@/lib/trips/schedule";
import { toMatchTrip, type MatchRow } from "./adapter";
import { buildCard, describeAreas, type AnonymousCard } from "./cards";
import { matchTrips, type PairMatch } from "./pair";
import { attachPriorities } from "@/lib/profile/prefs-db";
import { matchInclude } from "./service";
import { loadSectors } from "./sectors";
import {
  OPEN_STATUSES,
  StatusError,
  accept,
  cancel,
  canReveal,
  confirm,
  decline,
  hasAccepted,
  sideOf,
  type MatchState,
  type Side,
} from "./status";

/**
 * What a matched student may see about the other student, listed field by field. Names, the
 * university email, department, batch, degree, the trip's EXACT times and its fare range are shown
 * now, so the two can agree a price quickly. Map pins and custom place names stay private (the
 * exact pickup point is agreed by email).
 */
export type RevealedProfile = {
  name: string;
  email: string;
  department: string;
  batch: number;
  degreeLevel: "BACHELORS" | "MASTERS";
  trip: {
    role: "OFFER" | "FIND";
    tripType: "REGULAR" | "ONE_TIME";
    direction: "TO_NUST" | "FROM_NUST" | "BOTH";
    event: { name: string; date: string } | null;
    schedule: string[];
    areas: { home: string; campus: string };
    vehicle: {
      type: string | null;
      preference: string | null;
      seatsAvailable: number | null;
    };
    /** The other student's fare range in PKR, shown only after both accept. */
    fare: { min: number; max: number } | null;
  };
};

export type MatchItem = {
  id: string;
  status: string;
  /** Who started it: you, the other student, or the system/admin. */
  startedBy: "YOU" | "THEM" | "SYSTEM";
  mySide: Side;
  myTripId: string;
  score: number;
  createdAt: string;
  actions: { accept: boolean; decline: boolean; cancel: boolean; confirm: boolean };
  /**
   * The request is open and this student has not answered it yet. This is what "Incoming" means.
   * It stays true when the ride has filled up meanwhile (accepting is then switched off, see
   * `unavailable`), so such a request is still shown as waiting for a reply, with the reason.
   */
  awaitingYou: boolean;
  /**
   * Set on a request that is still open but can no longer be accepted: its ride is full now
   * (FULL), or a trip was paused, edited or finished, or a profile changed (CHANGED). Declining
   * and withdrawing still work; accepting is switched off until the pair matches again.
   */
  unavailable: "FULL" | "CHANGED" | null;
  other:
    | { revealed: false; card: AnonymousCard }
    | { revealed: true; profile: RevealedProfile };
};

const can = (fn: () => unknown): boolean => {
  try {
    const r = fn();
    return typeof r === "object" && r !== null && Object.keys(r as object).length > 0;
  } catch (e) {
    if (e instanceof StatusError) return false;
    throw e;
  }
};

/** The student's own requests and matches, newest first. Closed ones (declined, cancelled) are included; the page hides them. */
export async function listMyMatches(
  db: PrismaClient,
  studentId: string,
  now: Date = new Date(),
): Promise<MatchItem[]> {
  // Unanswered requests older than the limit disappear, so they never show as waiting.
  await expireStaleRequests(db, studentId, now);
  const matches = await db.match.findMany({
    where: { OR: [{ providerStudentId: studentId }, { seekerStudentId: studentId }] },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  if (matches.length === 0) return [];

  const tripIds = [
    ...new Set(matches.flatMap((m) => [m.providerTripId, m.seekerTripId])),
  ];
  const trips = await db.trip.findMany({
    where: { id: { in: tripIds } },
    include: matchInclude,
  });
  await attachPriorities(db, trips);
  const tripById = new Map(trips.map((t) => [t.id, t as unknown as MatchRow]));
  const sectors = await loadSectors(db);

  // Contact details are loaded ONLY for students whose match is mutually accepted or confirmed.
  const revealIds = new Set<string>();
  for (const m of matches)
    if (canReveal(m as MatchState, studentId))
      revealIds.add(
        m.providerStudentId === studentId ? m.seekerStudentId : m.providerStudentId,
      );
  const people = revealIds.size
    ? await db.student.findMany({
        where: { id: { in: [...revealIds] } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const personById = new Map(people.map((p) => [p.id, p]));

  const items: MatchItem[] = [];
  for (const m of matches) {
    const side = sideOf(m as MatchState, studentId)!;
    const mine = tripById.get(side === "PROVIDER" ? m.providerTripId : m.seekerTripId);
    const theirs = tripById.get(side === "PROVIDER" ? m.seekerTripId : m.providerTripId);
    if (!mine || !theirs) continue;
    const otherId = side === "PROVIDER" ? m.seekerStudentId : m.providerStudentId;

    let other: MatchItem["other"];
    let unavailable: MatchItem["unavailable"] = null;
    if (canReveal(m as MatchState, studentId) && personById.has(otherId)) {
      const p = personById.get(otherId)!;
      other = {
        revealed: true,
        profile: {
          name: p.name,
          email: p.email,
          department: theirs.student.department.name,
          batch: theirs.student.batch,
          degreeLevel: theirs.student.degreeLevel,
          trip: {
            role: theirs.role,
            tripType: theirs.tripType,
            direction: theirs.direction,
            event:
              theirs.tripType === "ONE_TIME" && theirs.eventName && theirs.eventDate
                ? {
                    name: theirs.eventName,
                    date: theirs.eventDate.toISOString().slice(0, 10),
                  }
                : null,
            schedule: describeSchedule(theirs.schedule),
            areas: describeAreas(theirs, sectors),
            vehicle: {
              type: theirs.vehicleType,
              preference: theirs.vehiclePreference,
              seatsAvailable: theirs.role === "OFFER" ? theirs.seatsAvailable : null,
            },
            fare:
              theirs.fareMin !== null && theirs.fareMax !== null
                ? { min: theirs.fareMin, max: theirs.fareMax }
                : null,
          },
        },
      };
    } else {
      // Still anonymous: the same whitelisted card as in the feed.
      const a = toMatchTrip(mine, now);
      const b = toMatchTrip(theirs, now);
      let result: PairMatch | null = null;
      if (a && b) {
        const r = side === "PROVIDER" ? matchTrips(a, b) : matchTrips(b, a);
        if (r.match) result = r;
        else unavailable = r.reason === "FULL" ? "FULL" : "CHANGED";
      } else unavailable = "CHANGED";
      const fallback: PairMatch = {
        match: true,
        score: m.score,
        compatibleDays: [],
        summary: [],
        explanation: Array.isArray(m.explanation)
          ? (m.explanation as PairMatch["explanation"])
          : [],
      } as unknown as PairMatch;
      other = {
        revealed: false,
        card: buildCard(theirs, result ?? fallback, sectors, m.status),
      };
    }

    items.push({
      id: m.id,
      status: m.status,
      startedBy:
        m.requestedById === studentId ? "YOU" : m.requestedById ? "THEM" : "SYSTEM",
      mySide: side,
      myTripId: mine.id,
      score: m.score,
      createdAt: m.createdAt.toISOString(),
      unavailable: OPEN_STATUSES.includes(m.status) ? unavailable : null,
      awaitingYou:
        OPEN_STATUSES.includes(m.status) && !hasAccepted(m as MatchState, side),
      actions: {
        accept:
          OPEN_STATUSES.includes(m.status) &&
          unavailable === null &&
          can(() => accept(m, studentId, now)),
        decline: can(() => decline(m, studentId, now)),
        cancel: can(() => cancel(m, studentId, now).patch),
        confirm:
          m.status === "MUTUALLY_ACCEPTED" && can(() => confirm(m, studentId, now)),
      },
      other,
    });
  }
  return items;
}
