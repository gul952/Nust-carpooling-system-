/**
 * Which of the six journey steps a student can open yet. The sidebar greys out the rest and says
 * what to do first, so a new student is walked through the site in order instead of landing on an
 * empty Matches page.
 *
 * - Welcome, Account and Dashboard are always open.
 * - My trips opens once the student has said what they are looking for (offer, find or either).
 * - Matches and Requests open once they have at least one finished (non-draft) trip, because
 *   matching works from trips.
 */
export type JourneyProgress = {
  /** The student has chosen offer / find / either on the dashboard. */
  hasMode: boolean;
  /** Trips that are finished (ACTIVE or INACTIVE), not drafts. */
  finishedTrips: number;
};

export type StepLock = { open: true } | { open: false; reason: string };

const OPEN: StepLock = { open: true };

/** Lock state for each step, in the same order as STOPS (welcome ... requests). */
export function stepLocks(p: JourneyProgress | null): StepLock[] {
  // Until we know (still loading, or the request failed) nothing is locked: never block navigation.
  if (!p) return Array.from({ length: 6 }, () => OPEN);
  const tripsOpen: StepLock = p.hasMode
    ? OPEN
    : { open: false, reason: "Finish setting up on your dashboard first" };
  const matchOpen: StepLock = !p.hasMode
    ? tripsOpen
    : p.finishedTrips > 0
      ? OPEN
      : { open: false, reason: "Add a trip first" };
  return [OPEN, OPEN, OPEN, tripsOpen, matchOpen, matchOpen];
}
