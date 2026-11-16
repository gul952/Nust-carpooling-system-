import type { PairMatch } from "./pair";

/**
 * The trips a carpool actually covers: one key per direction and day (a weekday for a regular
 * commute, the event date for a one-time trip). Two carpools "overlap" for a seeker when they
 * share a key, which is what stops a seeker being booked twice for the same ride.
 */
export function bookedSlots(result: PairMatch, eventDate: string | null): string[] {
  const keys = new Set<string>();
  for (const leg of result.legs)
    for (const slot of leg.compatible)
      keys.add(`${leg.leg}:${slot.day ?? eventDate ?? "event"}`);
  return [...keys].sort();
}

export const overlaps = (a: readonly string[], b: readonly string[]): boolean => {
  const set = new Set(a);
  return b.some((k) => set.has(k));
};
