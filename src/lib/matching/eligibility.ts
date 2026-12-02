import { TUNING } from "./tuning";
import type { Leg, MatchTrip } from "./types";

export type IneligibleReason =
  | "WRONG_ROLES"
  | "SAME_STUDENT"
  | "ACCOUNT_INACTIVE"
  | "TRIP_INACTIVE"
  | "GENDER"
  | "FULL"
  | "FARE_NO_OVERLAP"
  | "TRIP_TYPE"
  | "EVENT_DATE"
  | "NO_COMMON_DIRECTION";

export type Eligibility = { ok: true } | { ok: false; reason: IneligibleReason };

/** The legs a trip covers: "Both ways" covers morning and evening. */
export function legsOf(trip: Pick<MatchTrip, "direction">): Leg[] {
  return trip.direction === "BOTH" ? ["TO_NUST", "FROM_NUST"] : [trip.direction];
}

export function commonLegs(
  a: Pick<MatchTrip, "direction">,
  b: Pick<MatchTrip, "direction">,
): Leg[] {
  const other = new Set(legsOf(b));
  return legsOf(a).filter((l) => other.has(l));
}

/** The overlap of two fare ranges, or null if they do not overlap. */
export function fareOverlap(
  a: Pick<MatchTrip, "fareMin" | "fareMax">,
  b: Pick<MatchTrip, "fareMin" | "fareMax">,
): { min: number; max: number } | null {
  const min = Math.max(a.fareMin, b.fareMin);
  const max = Math.min(a.fareMax, b.fareMax);
  return min <= max ? { min, max } : null;
}

/** Rupees between two fare ranges: 0 when they overlap or touch. */
export function fareGap(
  a: Pick<MatchTrip, "fareMin" | "fareMax">,
  b: Pick<MatchTrip, "fareMin" | "fareMax">,
): number {
  return Math.max(0, Math.max(a.fareMin, b.fareMin) - Math.min(a.fareMax, b.fareMax));
}

/**
 * The hard rules. A pair that fails any of these is never suggested, whatever else matches.
 * Gender is a prerequisite here and is deliberately NOT part of the score.
 * Everything else (location, time, destination, vehicle) is flexible and handled by scoring.
 */
export function checkEligibility(provider: MatchTrip, seeker: MatchTrip): Eligibility {
  const no = (reason: IneligibleReason): Eligibility => ({ ok: false, reason });

  if (provider.role !== "OFFER" || seeker.role !== "FIND") return no("WRONG_ROLES");
  if (provider.studentId === seeker.studentId) return no("SAME_STUDENT");
  if (!provider.accountActive || !seeker.accountActive) return no("ACCOUNT_INACTIVE");
  if (provider.status !== "ACTIVE" || seeker.status !== "ACTIVE")
    return no("TRIP_INACTIVE");
  if (provider.gender !== seeker.gender) return no("GENDER");
  if (provider.seatsAvailable === null || provider.seatsAvailable <= 0) return no("FULL");
  // Ranges that just miss each other (within the tolerance) are kept: the fare is agreed privately.
  if (fareGap(provider, seeker) > TUNING.fareToleranceRs) return no("FARE_NO_OVERLAP");
  if (provider.tripType !== seeker.tripType) return no("TRIP_TYPE");
  if (provider.tripType === "ONE_TIME" && provider.eventDate !== seeker.eventDate)
    return no("EVENT_DATE");
  if (commonLegs(provider, seeker).length === 0) return no("NO_COMMON_DIRECTION");
  return { ok: true };
}
