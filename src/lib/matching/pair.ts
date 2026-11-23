import { DAYS } from "@/config/app";
import { DAY_LABEL, type Day } from "@/lib/trips/schedule";
import {
  checkEligibility,
  commonLegs,
  fareOverlap,
  legsOf,
  type IneligibleReason,
} from "./eligibility";
import { blendWeights } from "./priorities";
import {
  destinationFactor,
  fareFactor,
  locationFactor,
  timeFactor,
  vehicleFactor,
  type TimeFactor,
} from "./factors";
import {
  explainPlace,
  explainRejectedLeg,
  explainTime,
  weightedScore,
  type ExplainLine,
  type Factors,
} from "./score";
import { TUNING } from "./tuning";
import type { Leg, MatchTrip, Slot } from "./types";

export type NoMatchReason = IneligibleReason | "LOCATION_TOO_FAR" | "NO_COMPATIBLE_TIME";
export type Strength = "STRONG" | "GOOD" | "FAIR" | "WEAK" | "NONE";

export type SlotResult = {
  day: Day | null;
  leg: Leg;
  providerMinutes: number;
  seekerMinutes: number;
  time: TimeFactor;
};

export type LegResult = {
  leg: Leg;
  /** Slots the seeker wants on this leg. */
  wanted: number;
  compatible: SlotResult[];
  /** Shared days whose times are too far apart. */
  tooFar: SlotResult[];
  /** Days the seeker wants that the provider has no time for. */
  missingDays: Day[];
  /** compatible / wanted, 0 to 1. */
  coverage: number;
  /** The percentage this leg alone would score (0 when nothing works). */
  score: number;
  strength: Strength;
};

export type PairMatch = {
  match: true;
  score: number;
  factors: Factors;
  /** The share of the seeker's wanted trips (day and direction) that work, 0 to 1. Scales the score. */
  coverage: number;
  /** Days (Monday first) with at least one compatible leg. Empty for one-time trips. */
  compatibleDays: Day[];
  legs: LegResult[];
  sameEvent: boolean;
  gapKm: number;
  explanation: ExplainLine[];
  /** One line per direction, e.g. "Going to NUST: Monday & Wednesday (strong match)". */
  summary: string[];
};
export type NoMatch = { match: false; reason: NoMatchReason };
export type PairResult = PairMatch | NoMatch;

const round = (n: number) => Number(n.toFixed(4));
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const dayIndex = (d: Day | null) => (d === null ? -1 : DAYS.indexOf(d));
const legLabel = (leg: Leg) => (leg === "TO_NUST" ? "Going to NUST" : "Leaving NUST");

const timeOf = (
  slot: Slot,
  leg: Leg,
): { minutes: number; flex: number | null } | null => {
  const minutes = leg === "TO_NUST" ? slot.goingMinutes : slot.leavingMinutes;
  if (minutes === null) return null;
  return {
    minutes,
    flex: leg === "TO_NUST" ? slot.goingFlexMinutes : slot.leavingFlexMinutes,
  };
};

// ───────────── Events ─────────────

export function normalizeEventName(name: string | null): string {
  return (name ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Two students are going to the same event when the names agree after tidying up, or one name's words
 * are all inside the other's (at least two words, so a lone "concert" is not enough).
 * The date must also be equal (a hard rule in the eligibility check). A different name alone never
 * rejects a pair: it simply earns no bonus.
 */
export function isSameEvent(
  a: Pick<MatchTrip, "eventName" | "eventDate">,
  b: Pick<MatchTrip, "eventName" | "eventDate">,
): boolean {
  if (!a.eventDate || a.eventDate !== b.eventDate) return false;
  const x = normalizeEventName(a.eventName);
  const y = normalizeEventName(b.eventName);
  if (!x || !y) return false;
  if (x === y) return true;
  const [small, large] = x.split(" ").length <= y.split(" ").length ? [x, y] : [y, x];
  const smallWords = small.split(" ");
  const largeWords = new Set(large.split(" "));
  return smallWords.length >= 2 && smallWords.every((w) => largeWords.has(w));
}

// ───────────── Slot comparison ─────────────

/** Compares what the seeker wants on one leg with what the provider offers, day by day. */
function compareLeg(provider: MatchTrip, seeker: MatchTrip, leg: Leg) {
  const compatible: SlotResult[] = [];
  const tooFar: SlotResult[] = [];
  const missingDays: Day[] = [];
  let wanted = 0;

  for (const s of seeker.slots) {
    const want = timeOf(s, leg);
    if (!want) continue;
    wanted++;
    const offer = provider.slots.find((p) => p.day === s.day && timeOf(p, leg));
    const have = offer && timeOf(offer, leg);
    if (!have) {
      if (s.day) missingDays.push(s.day);
      continue;
    }
    const time = timeFactor(have.minutes, have.flex, want.minutes, want.flex);
    const result: SlotResult = {
      day: s.day,
      leg,
      providerMinutes: have.minutes,
      seekerMinutes: want.minutes,
      time,
    };
    (time.feasible ? compatible : tooFar).push(result);
  }
  const byDay = (a: SlotResult, b: SlotResult) => dayIndex(a.day) - dayIndex(b.day);
  return {
    wanted,
    compatible: compatible.sort(byDay),
    tooFar: tooFar.sort(byDay),
    // Week order, so the result never depends on the order the days were saved in.
    missingDays: missingDays.sort((a, b) => dayIndex(a) - dayIndex(b)),
  };
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const coverageMultiplier = (coverage: number) =>
  TUNING.coverageFloor + (1 - TUNING.coverageFloor) * clamp01(coverage);

function strengthOf(score: number, any: boolean): Strength {
  if (!any) return "NONE";
  const t = TUNING.strength;
  return score >= t.strong
    ? "STRONG"
    : score >= t.good
      ? "GOOD"
      : score >= t.fair
        ? "FAIR"
        : "WEAK";
}
const STRENGTH_TEXT: Record<Strength, string> = {
  STRONG: "strong match",
  GOOD: "good match",
  FAIR: "fair match",
  WEAK: "weak match",
  NONE: "not compatible",
};

function dayList(days: (Day | null)[]): string {
  const names = days.map((d) => (d ? DAY_LABEL[d] : "the event day"));
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

// ───────────── The pair ─────────────

/**
 * The full match between one provider trip and one seeker trip.
 *  1. Hard rules (Part 7): gender, seats, fare overlap, event date, and so on.
 *  2. The home areas must be able to meet (either side's reach can bridge the gap).
 *  3. Every (day, direction) slot both students have is compared separately. A pair works if at least
 *     one slot does, so it can be a Monday-and-Wednesday match or a morning-only match.
 *  4. The time factor is the average over the slots that work, scaled by coverage (the share of the
 *     seeker's wanted slots that work), so partial matches count but score lower.
 *  5. Same event adds a bonus; a different event name never rejects.
 */
export function matchTrips(provider: MatchTrip, seeker: MatchTrip): PairResult {
  const eligibility = checkEligibility(provider, seeker);
  if (!eligibility.ok) return { match: false, reason: eligibility.reason };

  const destination = destinationFactor(provider.campus, seeker.campus);
  const location = locationFactor(provider, seeker, destination.point);
  if (!location.feasible) return { match: false, reason: "LOCATION_TOO_FAR" };

  const legs = commonLegs(provider, seeker);
  const compared = legs.map((leg) => ({ leg, ...compareLeg(provider, seeker, leg) }));
  const allCompatible = compared.flatMap((c) => c.compatible);
  if (allCompatible.length === 0) return { match: false, reason: "NO_COMPATIBLE_TIME" };

  const vehicle = vehicleFactor(provider.vehicleType, seeker.vehiclePreference);
  const fare = fareFactor(provider, seeker);
  const fareClose = !fareOverlap(provider, seeker);
  const weights = blendWeights(provider.weights, seeker.weights);
  const sameEvent = provider.tripType === "ONE_TIME" && isSameEvent(provider, seeker);
  const bonus = sameEvent ? TUNING.sameEventBonus : 0;
  const withBonus = (pct: number) => Math.min(100, pct + bonus);

  const base = {
    location: location.score,
    destination: destination.score,
    vehicle,
    fare,
  };
  // Coverage counts EVERYTHING the seeker wants, including directions the provider does not offer,
  // so a driver who covers both ways ranks above one who covers only one way.
  const wantedTotal = seekerWantedSlots(seeker);
  const coverage = allCompatible.length / Math.max(1, wantedTotal);
  const factors: Factors = {
    ...base,
    time: round(mean(allCompatible.map((c) => c.time.score))),
  };

  const legResults: LegResult[] = compared.map((c) => {
    const coverage = c.wanted === 0 ? 0 : c.compatible.length / c.wanted;
    const any = c.compatible.length > 0;
    const score = any
      ? withBonus(
          Math.round(
            weightedScore(
              {
                ...base,
                time: round(mean(c.compatible.map((x) => x.time.score))),
              },
              weights,
            ) * coverageMultiplier(coverage),
          ),
        )
      : 0;
    return {
      leg: c.leg,
      wanted: c.wanted,
      compatible: c.compatible,
      tooFar: c.tooFar,
      missingDays: c.missingDays,
      coverage: round(coverage),
      score,
      strength: strengthOf(score, any),
    };
  });

  const compatibleDays = [
    ...new Set(allCompatible.flatMap((c) => (c.day ? [c.day] : []))),
  ].sort((a, b) => dayIndex(a) - dayIndex(b));

  // ── explanation ──
  const firstLeg = legResults.find((l) => l.compatible.length > 0)!.leg;
  const place = explainPlace({
    leg: firstLeg,
    location,
    destination,
    vehicle,
    fareClose,
  });
  const placeCount = place[1]?.text.startsWith("Needs a detour") ? 2 : 1;
  const lines: ExplainLine[] = [];
  if (sameEvent) lines.push({ ok: true, text: `Same event: ${provider.eventName}` });
  lines.push(...place.slice(0, placeCount));
  for (const lr of legResults) {
    if (lr.compatible.length > 0) {
      const best = lr.compatible.reduce((a, b) => (b.time.score > a.time.score ? b : a));
      lines.push(explainTime(best.providerMinutes, best.time));
    } else {
      lines.push(explainRejectedLeg(lr.leg, lr.tooFar.length > 0 ? "TIME" : "NO_TIME"));
    }
  }
  if (provider.tripType === "REGULAR") {
    lines.push({ ok: true, text: `Compatible days: ${dayList(compatibleDays)}` });
  }
  const compatibleCount = allCompatible.length;
  if (compatibleCount < wantedTotal) {
    lines.push({
      ok: false,
      text: `Works for ${compatibleCount} of ${wantedTotal} requested trips`,
    });
  }
  const missingLegs = seekerLegsNotCovered(seeker, provider);
  for (const leg of missingLegs) {
    // The seeker wants this leg but the provider's trip does not cover it, so only the other leg is matched.
    lines.push({
      ok: false,
      text: `Covers ${leg === "TO_NUST" ? "leaving" : "going to"} NUST only`,
    });
  }
  lines.push(...place.slice(placeCount));

  const summary = legResults.map((lr) =>
    lr.compatible.length > 0
      ? `${legLabel(lr.leg)}: ${dayList(lr.compatible.map((c) => c.day))} (${STRENGTH_TEXT[lr.strength]})`
      : `${legLabel(lr.leg)}: ${STRENGTH_TEXT.NONE}`,
  );

  return {
    match: true,
    score: withBonus(
      Math.round(weightedScore(factors, weights) * coverageMultiplier(coverage)),
    ),
    coverage: round(coverage),
    factors,
    compatibleDays,
    legs: legResults,
    sameEvent,
    gapKm: location.gapKm ?? 0,
    explanation: lines,
    summary,
  };
}

/** How many (day, direction) trips the seeker wants in total. */
function seekerWantedSlots(seeker: MatchTrip): number {
  return legsOf(seeker).reduce(
    (n, leg) => n + seeker.slots.filter((s) => timeOf(s, leg)).length,
    0,
  );
}

/** Legs the seeker wants that the provider's trip does not cover. */
function seekerLegsNotCovered(seeker: MatchTrip, provider: MatchTrip): Leg[] {
  const covered = new Set(commonLegs(provider, seeker));
  const wanted: Leg[] =
    seeker.direction === "BOTH" ? ["TO_NUST", "FROM_NUST"] : [seeker.direction];
  return wanted.filter((l) => !covered.has(l));
}

// ───────────── Ranking ─────────────

/** Best first: score, then more working trips, then the smaller gap. */
export function compareMatches(a: PairMatch, b: PairMatch): number {
  const count = (m: PairMatch) => m.legs.reduce((n, l) => n + l.compatible.length, 0);
  return b.score - a.score || count(b) - count(a) || a.gapKm - b.gapKm;
}

export type Candidate = { trip: MatchTrip; result: PairMatch };

/**
 * Every trip on the other side that matches `subject`, best first. `subject` can be a provider or a
 * seeker; the other trips must be on the opposite side. Pairs that do not match are left out.
 */
export function matchAgainst(subject: MatchTrip, others: MatchTrip[]): Candidate[] {
  const out: Candidate[] = [];
  for (const other of others) {
    const result =
      subject.role === "OFFER" ? matchTrips(subject, other) : matchTrips(other, subject);
    if (result.match) out.push({ trip: other, result });
  }
  return out.sort((a, b) => compareMatches(a.result, b.result));
}

export type PairedMatch = { provider: MatchTrip; seeker: MatchTrip; result: PairMatch };

/** All matching provider and seeker pairs among the given trips, best first (used by the admin tools). */
export function findAllMatches(trips: MatchTrip[], minScore = 0): PairedMatch[] {
  const providers = trips.filter((t) => t.role === "OFFER");
  const seekers = trips.filter((t) => t.role === "FIND");
  const out: PairedMatch[] = [];
  for (const provider of providers) {
    for (const seeker of seekers) {
      const result = matchTrips(provider, seeker);
      if (result.match && result.score >= minScore)
        out.push({ provider, seeker, result });
    }
  }
  return out.sort((a, b) => compareMatches(a.result, b.result));
}
