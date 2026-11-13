import type { PrismaClient } from "@/generated/prisma/client";
import type { Notifier } from "@/lib/notify";
import { describeSchedule } from "@/lib/trips/schedule";
import { TripError } from "@/lib/trips/service";
import { toMatchTrip, type MatchRow } from "./adapter";
import { describeAreas } from "./cards";
import { matchTrips } from "./pair";
import { matchInclude } from "./service";
import {
  StatusError,
  accept,
  cancel,
  canReveal,
  confirm,
  decline,
  hasAccepted,
  newRequest,
  sideOf,
  takesSeat,
  type MatchState,
} from "./status";

type Db = PrismaClient;
type Actor = { id: string };

const NOT_AVAILABLE = () =>
  new TripError(404, "MATCH_NOT_AVAILABLE", "This match is no longer available.");

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

/** Takes one of the provider's seats, or fails (rolling the whole acceptance back) when none is left. */
async function takeSeat(tx: Tx, providerTripId: string) {
  const seat = await tx.trip.updateMany({
    where: { id: providerTripId, seatsAvailable: { gt: 0 } },
    data: { seatsAvailable: { decrement: 1 } },
  });
  if (seat.count !== 1)
    throw new TripError(
      409,
      "FULL",
      "This ride has no seats left, so it cannot be confirmed.",
    );
}

/** Rule refusals become API errors. */
async function guarded<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof StatusError) throw new TripError(e.httpStatus, e.code, e.message);
    throw e;
  }
}

/** Tells the people involved, after the change is saved. A mail failure never undoes the action. */
async function tell(
  notify: Notifier | undefined,
  event: Parameters<Notifier>[0],
): Promise<void> {
  if (!notify || event.to.length === 0) return;
  try {
    await notify(event);
  } catch (e) {
    console.error("match notification failed", e instanceof Error ? e.message : e);
  }
}

async function recipients(db: Db, ids: string[]) {
  const rows = await db.student.findMany({
    where: { id: { in: ids } },
    select: { email: true, name: true },
  });
  return rows.map((r) => ({ email: r.email, name: r.name }));
}

export type RequestOutcome = {
  matchId: string;
  status: string;
  outcome: "REQUESTED" | "ACCEPTED" | "ALREADY_REQUESTED";
};

/**
 * "Request match" on a card. The pair is re-checked on the server from fresh data (the client
 * only names two trips, never a score), so a student cannot request someone the engine would not
 * show them. If the other student had already asked, this counts as accepting.
 */
export async function requestMatch(
  db: Db,
  actor: Actor,
  myTripId: string,
  otherTripId: string,
  notify?: Notifier,
  now: Date = new Date(),
): Promise<RequestOutcome> {
  return guarded(async () => {
    const [mine, other] = await Promise.all([
      db.trip.findFirst({
        where: { id: myTripId, studentId: actor.id },
        include: matchInclude,
      }),
      db.trip.findFirst({
        where: { id: otherTripId, studentId: { not: actor.id } },
        include: matchInclude,
      }),
    ]);
    if (!mine || !other) throw NOT_AVAILABLE();
    const a = toMatchTrip(mine as MatchRow, now);
    const b = toMatchTrip(other as MatchRow, now);
    if (!a || !b) throw NOT_AVAILABLE();
    const [providerRow, seekerRow] =
      mine.role === "OFFER" ? [mine, other] : [other, mine];
    const [provider, seeker] = mine.role === "OFFER" ? [a, b] : [b, a];
    const result = matchTrips(provider, seeker);
    if (!result.match) throw NOT_AVAILABLE();

    const mySide = mine.role === "OFFER" ? "PROVIDER" : "SEEKER";
    const key = { providerTripId: providerRow.id, seekerTripId: seekerRow.id };

    const settle = async (): Promise<RequestOutcome> =>
      db.$transaction(async (tx) => {
        const existing = await tx.match.findUnique({
          where: { providerTripId_seekerTripId: key },
        });
        if (!existing) {
          const created = await tx.match.create({
            data: {
              ...key,
              providerStudentId: providerRow.studentId,
              seekerStudentId: seekerRow.studentId,
              score: result.score,
              explanation: result.explanation,
              ...newRequest(mySide, actor.id, now),
            },
          });
          return { matchId: created.id, status: created.status, outcome: "REQUESTED" };
        }
        if (existing.status === "DECLINED" || existing.status === "CANCELLED")
          throw NOT_AVAILABLE();
        const side = sideOf(existing, actor.id);
        if (side && hasAccepted(existing, side))
          return {
            matchId: existing.id,
            status: existing.status,
            outcome: "ALREADY_REQUESTED",
          };
        const patch = accept(existing, actor.id, now);
        const res = await tx.match.updateMany({
          where: { id: existing.id, status: existing.status },
          data: patch,
        });
        if (res.count !== 1) throw CONFLICT();
        if (takesSeat(patch)) await takeSeat(tx, providerRow.id);
        return {
          matchId: existing.id,
          status: patch.status ?? existing.status,
          outcome: "ACCEPTED",
        };
      });

    let outcome: RequestOutcome;
    try {
      outcome = await settle();
    } catch (e) {
      // Two students pressed Request at the same moment: the second finds the first's row.
      if ((e as { code?: string }).code !== "P2002") throw e;
      outcome = await settle();
    }

    if (outcome.outcome === "REQUESTED")
      await tell(notify, {
        type: "REQUESTED",
        to: await recipients(db, [other.studentId]),
      });
    if (outcome.outcome === "ACCEPTED" && outcome.status === "CONFIRMED")
      await tell(notify, {
        type: "CONFIRMED",
        to: await recipients(db, [mine.studentId, other.studentId]),
      });
    return outcome;
  });
}

/** Loads a match the student takes part in. A stranger gets the same 404 as a missing match. */
async function ownMatch(db: Db, actor: Actor, matchId: string) {
  const m = await db.match.findUnique({ where: { id: matchId } });
  if (!m || (m.providerStudentId !== actor.id && m.seekerStudentId !== actor.id))
    throw new TripError(404, "MATCH_NOT_FOUND", "Match not found.");
  return m;
}

const CONFLICT = () =>
  new TripError(
    409,
    "CONFLICT",
    "This match just changed. Please refresh and try again.",
  );

/** Accept or decline a request you received. Both accepting reveals the profiles. */
export async function respondToMatch(
  db: Db,
  actor: Actor,
  matchId: string,
  action: "ACCEPT" | "DECLINE",
  notify?: Notifier,
  now: Date = new Date(),
): Promise<{ matchId: string; status: string }> {
  return guarded(async () => {
    const m = await ownMatch(db, actor, matchId);
    const patch =
      action === "ACCEPT" ? accept(m, actor.id, now) : decline(m, actor.id, now);
    if (Object.keys(patch).length === 0) return { matchId, status: m.status };
    await db.$transaction(async (tx) => {
      const res = await tx.match.updateMany({
        where: { id: matchId, status: m.status },
        data: patch,
      });
      if (res.count !== 1) throw CONFLICT();
      if (takesSeat(patch)) await takeSeat(tx, m.providerTripId);
    });
    const status = patch.status ?? m.status;
    if (status === "CONFIRMED")
      await tell(notify, {
        type: "CONFIRMED",
        to: await recipients(db, [m.providerStudentId, m.seekerStudentId]),
      });
    return { matchId, status };
  });
}

/**
 * Finishes a row an earlier version left in MUTUALLY_ACCEPTED (both accepted, no seat taken yet).
 * New requests never wait here, because the second accept confirms them.
 */
export async function confirmMatch(
  db: Db,
  actor: Actor,
  matchId: string,
  notify?: Notifier,
  now: Date = new Date(),
): Promise<{ matchId: string; status: string }> {
  return guarded(async () => {
    const m = await ownMatch(db, actor, matchId);
    const patch = confirm(m, actor.id, now);
    if (Object.keys(patch).length === 0) return { matchId, status: m.status };
    await db.$transaction(async (tx) => {
      const res = await tx.match.updateMany({
        where: { id: matchId, status: "MUTUALLY_ACCEPTED" },
        data: patch,
      });
      if (res.count !== 1) throw CONFLICT();
      await takeSeat(tx, m.providerTripId);
    });
    await tell(notify, {
      type: "CONFIRMED",
      to: await recipients(db, [m.providerStudentId, m.seekerStudentId]),
    });
    return { matchId, status: "CONFIRMED" };
  });
}

/** Either student ends an open or accepted match (withdraws a request, or leaves a carpool). */
export async function cancelMatch(
  db: Db,
  actor: Actor,
  matchId: string,
  notify?: Notifier,
  now: Date = new Date(),
): Promise<{ matchId: string; status: string }> {
  return guarded(async () => {
    const m = await ownMatch(db, actor, matchId);
    const { patch, freesSeat } = cancel(m, actor.id, now);
    await db.$transaction(async (tx) => {
      const res = await tx.match.updateMany({
        where: { id: matchId, status: m.status },
        data: patch,
      });
      if (res.count !== 1) throw CONFLICT();
      if (freesSeat)
        await tx.$executeRaw`UPDATE "Trip" SET "seatsAvailable" = LEAST("seatsAvailable" + 1, "totalSeats") WHERE "id" = ${m.providerTripId}`;
    });
    // Tell the other student only when something real (an accepted or confirmed match) ended.
    if (m.status === "MUTUALLY_ACCEPTED" || m.status === "CONFIRMED") {
      const otherId =
        m.providerStudentId === actor.id ? m.seekerStudentId : m.providerStudentId;
      await tell(notify, { type: "CANCELLED", to: await recipients(db, [otherId]) });
    }
    return { matchId, status: "CANCELLED" };
  });
}
