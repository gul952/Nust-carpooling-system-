import type { AnonymousCard } from "./cards";

/**
 * Sorting and filtering for the Matches list. It only rearranges cards the server already sent;
 * it never adds information, so the anonymous card rules are untouched.
 */
export type FeedSort = "best" | "new" | "days";
export type FeedStrength = "all" | "good" | "strong";
export type FeedVehicle = "any" | "CAR" | "MOTORBIKE";
export type FeedView = {
  sort: FeedSort;
  strength: FeedStrength;
  vehicle: FeedVehicle;
  hidePartial: boolean;
};

export const DEFAULT_VIEW: FeedView = {
  sort: "best",
  strength: "all",
  vehicle: "any",
  hidePartial: false,
};

const RANK = { STRONG: 4, GOOD: 3, FAIR: 2, WEAK: 1, NONE: 0 } as const;
const MIN_RANK: Record<FeedStrength, number> = { all: 0, good: 3, strong: 4 };

type Card = Pick<
  AnonymousCard,
  "score" | "strength" | "isNew" | "partial" | "compatibleDays" | "role" | "vehicle"
>;

export function applyFeedView<T extends Card>(cards: T[], view: FeedView): T[] {
  const kept = cards.filter(
    (c) =>
      RANK[c.strength] >= MIN_RANK[view.strength] &&
      !(view.hidePartial && c.partial) &&
      (view.vehicle === "any" || c.role !== "OFFER" || c.vehicle.type === view.vehicle),
  );
  // Array.prototype.sort is stable, so cards that tie keep the server's order (best first).
  const byScore = (a: T, b: T) => b.score - a.score;
  const order: Record<FeedSort, (a: T, b: T) => number> = {
    best: byScore,
    new: (a, b) => Number(b.isNew) - Number(a.isNew) || byScore(a, b),
    days: (a, b) => b.compatibleDays.length - a.compatibleDays.length || byScore(a, b),
  };
  return [...kept].sort(order[view.sort]);
}

/** Which controls are worth showing for this list. */
export function feedControls(cards: Card[]) {
  return {
    show: cards.length >= 3,
    vehicle:
      cards.some((c) => c.role === "OFFER" && c.vehicle.type === "CAR") &&
      cards.some((c) => c.role === "OFFER" && c.vehicle.type === "MOTORBIKE"),
    partial: cards.some((c) => c.partial),
    newOnes: cards.some((c) => c.isNew),
  };
}
