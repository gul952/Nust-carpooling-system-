/**
 * The request status machine (plan section 53), as pure functions with no database.
 *
 * Who asked is stored as `requestedById`. A student-requested match starts as REQUEST_SENT with the
 * requester's side already accepted. An admin-created or system-suggested match starts with neither
 * side accepted. When the SECOND side accepts, the carpool is CONFIRMED right away (owner decision:
 * one side asks, the other accepts, and that is the confirmation). Full profiles are revealed in
 * CONFIRMED (and in the older MUTUALLY_ACCEPTED, kept only so no existing row gets stuck), which
 * need BOTH acceptance times (the database also enforces this).
 *
 *   REQUEST_SENT / PENDING / SYSTEM_SUGGESTED --second side accepts--> CONFIRMED (a seat is taken)
 *   REQUEST_SENT / PENDING / SYSTEM_SUGGESTED --recipient declines--> DECLINED
 *   anything open --either student cancels--> CANCELLED (a confirmed seat is given back)
 */
export type MatchStatus =
  | "SYSTEM_SUGGESTED"
  | "REQUEST_SENT"
  | "PENDING"
  | "DECLINED"
  | "MUTUALLY_ACCEPTED"
  | "CONFIRMED"
  | "CANCELLED";

export type MatchSource = "SYSTEM_SUGGESTED" | "STUDENT_REQUESTED" | "ADMIN_CREATED";
export type Side = "PROVIDER" | "SEEKER";

export type MatchState = {
  status: MatchStatus;
  source: MatchSource;
  requestedById: string | null;
  providerStudentId: string;
  seekerStudentId: string;
  providerAcceptedAt: Date | null;
  seekerAcceptedAt: Date | null;
};

export type MatchPatch = Partial<{
  status: MatchStatus;
  providerAcceptedAt: Date;
  seekerAcceptedAt: Date;
  respondedAt: Date;
  confirmedAt: Date;
  cancelledAt: Date;
}>;

/** A rule refusal, carrying the HTTP status the API should answer with. */
export class StatusError extends Error {
  constructor(
    readonly httpStatus: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Waiting for someone to respond. */
export const OPEN_STATUSES: readonly MatchStatus[] = [
  "SYSTEM_SUGGESTED",
  "REQUEST_SENT",
  "PENDING",
];
/** Full profiles may be shown only in these statuses. */
export const REVEAL_STATUSES: readonly MatchStatus[] = ["MUTUALLY_ACCEPTED", "CONFIRMED"];
/** Nothing more can happen. */
export const FINAL_STATUSES: readonly MatchStatus[] = ["DECLINED", "CANCELLED"];

export function sideOf(m: MatchState, studentId: string): Side | null {
  if (m.providerStudentId === studentId) return "PROVIDER";
  if (m.seekerStudentId === studentId) return "SEEKER";
  return null;
}

const acceptedAt = (m: MatchState, side: Side) =>
  side === "PROVIDER" ? m.providerAcceptedAt : m.seekerAcceptedAt;

export function hasAccepted(m: MatchState, side: Side): boolean {
  return acceptedAt(m, side) !== null;
}

export function canReveal(m: MatchState, studentId: string): boolean {
  return (
    sideOf(m, studentId) !== null &&
    REVEAL_STATUSES.includes(m.status) &&
    m.providerAcceptedAt !== null &&
    m.seekerAcceptedAt !== null
  );
}

function need(m: MatchState, studentId: string): Side {
  const side = sideOf(m, studentId);
  if (!side) throw new StatusError(404, "MATCH_NOT_FOUND", "Match not found.");
  return side;
}

/** The student accepts. Accepting twice changes nothing. The second side accepting confirms the carpool. */
export function accept(m: MatchState, studentId: string, now: Date): MatchPatch {
  const side = need(m, studentId);
  if (!OPEN_STATUSES.includes(m.status)) {
    if (hasAccepted(m, side) && !FINAL_STATUSES.includes(m.status)) return {};
    throw new StatusError(409, "NOT_OPEN", "This match can no longer be accepted.");
  }
  if (hasAccepted(m, side)) return {};
  const other: Side = side === "PROVIDER" ? "SEEKER" : "PROVIDER";
  const mine = side === "PROVIDER" ? "providerAcceptedAt" : "seekerAcceptedAt";
  const patch: MatchPatch = { [mine]: now };
  if (hasAccepted(m, other)) {
    patch.status = "CONFIRMED";
    patch.respondedAt = now;
    patch.confirmedAt = now;
  }
  return patch;
}

/** Only the student who RECEIVED the request (and has not accepted) can decline it. */
export function decline(m: MatchState, studentId: string, now: Date): MatchPatch {
  const side = need(m, studentId);
  if (!OPEN_STATUSES.includes(m.status))
    throw new StatusError(409, "NOT_OPEN", "This request can no longer be declined.");
  if (m.requestedById === studentId || hasAccepted(m, side))
    throw new StatusError(
      409,
      "CANNOT_DECLINE_OWN",
      "You started this request. Cancel it instead.",
    );
  return { status: "DECLINED", respondedAt: now };
}

/** Either student can end an open or accepted match. Returns whether a confirmed seat is freed. */
export function cancel(
  m: MatchState,
  studentId: string,
  now: Date,
): { patch: MatchPatch; freesSeat: boolean } {
  need(m, studentId);
  if (FINAL_STATUSES.includes(m.status))
    throw new StatusError(409, "NOT_OPEN", "This match is already closed.");
  return {
    patch: { status: "CANCELLED", cancelledAt: now },
    freesSeat: m.status === "CONFIRMED",
  };
}

/** True when applying this patch confirms the carpool, so the caller must take the provider's seat. */
export const takesSeat = (patch: MatchPatch): boolean => patch.status === "CONFIRMED";

/**
 * Only for a row that an earlier version left in MUTUALLY_ACCEPTED (both accepted, no seat taken):
 * either student can finish it. New requests never stop there, because the second accept confirms.
 */
export function confirm(m: MatchState, studentId: string, now: Date): MatchPatch {
  need(m, studentId);
  if (m.status === "CONFIRMED") return {};
  if (m.status !== "MUTUALLY_ACCEPTED")
    throw new StatusError(409, "NOT_ACCEPTED", "Both students must accept first.");
  return { status: "CONFIRMED", confirmedAt: now };
}

/** The initial row for a student-started request: the requester's side is already accepted. */
export function newRequest(
  requesterSide: Side,
  requesterId: string,
  now: Date,
): {
  status: "REQUEST_SENT";
  source: "STUDENT_REQUESTED";
  requestedById: string;
  requestedAt: Date;
} & Partial<Record<"providerAcceptedAt" | "seekerAcceptedAt", Date>> {
  return {
    status: "REQUEST_SENT",
    source: "STUDENT_REQUESTED",
    requestedById: requesterId,
    requestedAt: now,
    ...(requesterSide === "PROVIDER"
      ? { providerAcceptedAt: now }
      : { seekerAcceptedAt: now }),
  };
}
