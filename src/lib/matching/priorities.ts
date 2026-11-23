import { SCORE_WEIGHTS } from "@/config/app";

/**
 * What matters most to a student. Each student ranks the five things the score is made of, and the
 * ranking becomes weights. Ranks to weights is a standard technique (rank-sum style weights: the
 * first rank gets the biggest weight, falling in steps), and it is easier for people than typing
 * percentages. The steps used are the site's original weights, 35 / 30 / 20 / 10 / 5, so a student
 * who never chooses gets exactly the original behaviour: the default ranking IS the original order.
 */
export const FACTOR_KEYS = [
  "location",
  "time",
  "destination",
  "vehicle",
  "fare",
] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];
export type Weights = Record<FactorKey, number>;

/** Weight of the 1st, 2nd, 3rd, 4th and 5th ranked factor. Adds up to 100. */
export const RANK_STEPS = [
  SCORE_WEIGHTS.location,
  SCORE_WEIGHTS.time,
  SCORE_WEIGHTS.destination,
  SCORE_WEIGHTS.vehicle,
  SCORE_WEIGHTS.fare,
] as const;

/** What the student sees when choosing: a plain name and a one-line explanation per factor. */
export const FACTOR_INFO: Record<FactorKey, { title: string; help: string }> = {
  location: { title: "Pickup area", help: "How close your pickup or drop-off areas are" },
  time: { title: "Timing", help: "How closely your departure times line up" },
  destination: {
    title: "Place at NUST",
    help: "Dropping off at the same place on campus",
  },
  vehicle: { title: "Vehicle", help: "A car or motorbike that suits the rider" },
  fare: { title: "Fare", help: "Fare ranges that overlap" },
};

export const DEFAULT_RANKING: readonly FactorKey[] = FACTOR_KEYS;

/** True for a list that contains each of the five factors exactly once. */
export function isValidRanking(x: unknown): x is FactorKey[] {
  return (
    Array.isArray(x) &&
    x.length === FACTOR_KEYS.length &&
    FACTOR_KEYS.every((k) => x.includes(k))
  );
}

/** Weights (adding up to 100) for a ranking, best first. An empty or invalid ranking gives the defaults. */
export function weightsFromRanking(
  ranking: readonly string[] | null | undefined,
): Weights {
  const order = isValidRanking(ranking) ? ranking : DEFAULT_RANKING;
  const w = {} as Weights;
  order.forEach((k, i) => (w[k] = RANK_STEPS[i]));
  return w;
}

/**
 * The weights for a pair: the average of both students' weights, so the percentage is the same
 * whichever of the two is looking at it, and neither student's priorities are ignored.
 */
export function blendWeights(a?: Weights, b?: Weights): Weights {
  const x = a ?? SCORE_WEIGHTS;
  const y = b ?? SCORE_WEIGHTS;
  const w = {} as Weights;
  for (const k of FACTOR_KEYS) w[k] = (x[k] + y[k]) / 2;
  return w;
}
