import type { PrismaClient } from "@/generated/prisma/client";
import type { AnonymousCard } from "@/lib/matching/cards";
import { eventHasPassed } from "@/lib/matching/adapter";
import { listMyMatches, type MatchItem } from "@/lib/matching/reveal";
import { findMatchFeed, type MatchFeed } from "@/lib/matching/service";
import { modeAllows } from "@/lib/profile/mode";
import { describeSchedule } from "@/lib/trips/schedule";

type SlotLike = Parameters<typeof describeSchedule>[0][number];
import { expireStaleRequests } from "@/lib/matching/expiry";
import { listTrips } from "@/lib/trips/service";

export type DashSide = "PROVIDER" | "SEEKER";

export type DashTrip = {
  id: string;
  role: "OFFER" | "FIND";
  status: "DRAFT" | "ACTIVE" | "INACTIVE";
  title: string;
  schedule: string[];
  full: boolean;
  /** A one-time trip whose day has passed: it no longer matches anyone. */
  ended: boolean;
};

export type SuggestedCard = { card: AnonymousCard; myTripId: string };

export type SideSummary = {
  side: DashSide;
  trips: DashTrip[];
  activeTrips: number;
  draftTrips: number;
  /** Best matches across this side's active trips, best first, one entry per other student's trip. */
  suggested: SuggestedCard[];
  suggestedTotal: number;
  /** Requests someone else sent that are waiting for this student's answer. */
  needsReply: number;
  /** Requests this student sent that are waiting for the other student. */
  waiting: number;
  /** Both accepted, waiting for the provider to confirm. */
  matched: MatchItem[];
  confirmed: MatchItem[];
};

export type DashboardSummary = {
  sides: SideSummary[];
  totals: { needsReply: number; confirmed: number };
  /** Trips on a side the student's profile has switched off. They are kept, but not shown or matched. */
  hiddenTrips: number;
};

type TripLike = {
  id: string;
  role: "OFFER" | "FIND";
  status: "DRAFT" | "ACTIVE" | "INACTIVE";
  tripType: "REGULAR" | "ONE_TIME";
  eventName: string | null;
  eventDate?: Date | null;
  seatsAvailable: number | null;
  schedule: SlotLike[];
};

const OPEN = ["REQUEST_SENT", "PENDING", "SYSTEM_SUGGESTED"];
const SUGGESTED_SHOWN = 3;

/**
 * Which sides a student sees: exactly the ones their choice allows. Switching to "Offer a ride"
 * removes the rider side, even if it still has old trips (those are kept, just not shown).
 */
export function visibleSides(mode: "OFFER" | "FIND" | "EITHER" | null): DashSide[] {
  if (!mode) return [];
  const sides: DashSide[] = [];
  if (modeAllows(mode, "OFFER")) sides.push("PROVIDER");
  if (modeAllows(mode, "FIND")) sides.push("SEEKER");
  return sides;
}

const sideOfRole = (role: "OFFER" | "FIND"): DashSide =>
  role === "OFFER" ? "PROVIDER" : "SEEKER";

/** Pure assembly from the trips, the match feeds of the active trips and the student's requests. */
export function summarize(
  mode: "OFFER" | "FIND" | "EITHER" | null,
  trips: TripLike[],
  feeds: MatchFeed[],
  items: MatchItem[],
  now: Date = new Date(),
): DashboardSummary {
  const sides = visibleSides(mode).map((side): SideSummary => {
    const mine = trips.filter((t) => sideOfRole(t.role) === side);
    const endedIds = new Set(
      mine
        .filter(
          (t) => t.tripType === "ONE_TIME" && eventHasPassed(t.eventDate ?? null, now),
        )
        .map((t) => t.id),
    );
    const ids = new Set(mine.map((t) => t.id));

    const best = new Map<string, SuggestedCard>();
    for (const feed of feeds) {
      if (!ids.has(feed.tripId)) continue;
      for (const card of [...feed.suggested, ...feed.others]) {
        // A request already in progress belongs in Requests, not in "suggested".
        if (card.status) continue;
        const known = best.get(card.tripId);
        if (!known || card.score > known.card.score)
          best.set(card.tripId, { card, myTripId: feed.tripId });
      }
    }
    const ranked = [...best.values()].sort(
      (a, b) => b.card.score - a.card.score || a.card.tripId.localeCompare(b.card.tripId),
    );

    const sideItems = items.filter((i) => i.mySide === side);
    return {
      side,
      trips: mine.map((t) => ({
        id: t.id,
        role: t.role,
        status: t.status,
        title: t.tripType === "ONE_TIME" && t.eventName ? t.eventName : "Regular commute",
        schedule: describeSchedule(t.schedule),
        full: t.role === "OFFER" && t.status === "ACTIVE" && t.seatsAvailable === 0,
        ended: endedIds.has(t.id),
      })),
      activeTrips: mine.filter((t) => t.status === "ACTIVE" && !endedIds.has(t.id))
        .length,
      draftTrips: mine.filter((t) => t.status === "DRAFT").length,
      suggested: ranked.slice(0, SUGGESTED_SHOWN),
      suggestedTotal: ranked.length,
      needsReply: sideItems.filter((i) => i.awaitingYou).length,
      waiting: sideItems.filter((i) => OPEN.includes(i.status) && !i.awaitingYou).length,
      matched: sideItems.filter((i) => i.status === "MUTUALLY_ACCEPTED"),
      confirmed: sideItems.filter((i) => i.status === "CONFIRMED"),
    };
  });
  return {
    sides,
    totals: {
      needsReply: sides.reduce((n, s) => n + s.needsReply, 0),
      confirmed: sides.reduce((n, s) => n + s.confirmed.length, 0),
    },
    hiddenTrips: mode ? trips.filter((t) => !modeAllows(mode, t.role)).length : 0,
  };
}

/** Everything the dashboard shows, from the database. Reads only the signed-in student's own data. */
export async function getDashboardSummary(
  db: PrismaClient,
  student: {
    id: string;
    mode: "OFFER" | "FIND" | "EITHER" | null;
    accountStatus: string;
  },
): Promise<DashboardSummary> {
  await expireStaleRequests(db, student.id);
  const trips = await listTrips(db, student.id);
  // An inactive student is hidden from matching, so they see no suggestions either. Trips on a
  // side the profile switched off are not matched, so they are not looked up at all.
  const active =
    student.accountStatus === "ACTIVE"
      ? trips.filter((t) => t.status === "ACTIVE" && modeAllows(student.mode, t.role))
      : [];
  const [feeds, items] = await Promise.all([
    Promise.all(active.map((t) => findMatchFeed(db, student.id, t.id))),
    listMyMatches(db, student.id),
  ]);
  return summarize(student.mode, trips, feeds, items);
}
