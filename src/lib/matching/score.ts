import { SCORE_WEIGHTS } from "@/config/app";
import type { Weights } from "./priorities";
import { formatMinutes } from "@/lib/trips/schedule";
import type { DestinationFactor, LocationFactor, TimeFactor } from "./factors";
import { TUNING } from "./tuning";
import type { Leg } from "./types";

export type Factors = {
  location: number;
  time: number;
  destination: number;
  vehicle: number;
  fare: number;
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * The compatibility percentage: each factor (0 to 1) times its weight. The default weights are
 * 35/30/20/10/5 (src/config/app.ts); a pair uses the blend of what each student said matters most
 * (priorities.ts). Gender is not here: it is a hard filter, never a score.
 */
export function weightedScore(f: Factors, weights: Weights = SCORE_WEIGHTS): number {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  const raw =
    clamp01(f.location) * weights.location +
    clamp01(f.time) * weights.time +
    clamp01(f.destination) * weights.destination +
    clamp01(f.vehicle) * weights.vehicle +
    clamp01(f.fare) * weights.fare;
  return Math.round((raw / total) * 100);
}

export type ExplainLine = { ok: boolean; text: string };

export type LegDetails = {
  leg: Leg;
  /** Time of day of the provider's trip, in minutes, to word "Morning" or "Evening". */
  providerMinutes: number;
  time: TimeFactor;
  location: LocationFactor;
  destination: DestinationFactor;
  vehicle: number;
  fare: number;
};

export function partOfDay(minutes: number): "Morning" | "Afternoon" | "Evening" {
  if (minutes < 12 * 60) return "Morning";
  if (minutes < 18 * 60) return "Afternoon";
  return "Evening";
}

const km = (n: number) => `${n.toFixed(1)} km`;
const minutesText = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;

/** The time line for one leg, e.g. "Morning times 15 minutes apart, within your flexibility". */
export function explainTime(providerMinutes: number, time: TimeFactor): ExplainLine {
  const day = partOfDay(providerMinutes);
  return time.diffMinutes === 0
    ? { ok: true, text: `${day} times match exactly` }
    : {
        ok: true,
        text: `${day} times ${minutesText(time.diffMinutes)} apart, within your flexibility`,
      };
}

/**
 * The lines about place, vehicle and fare. They are neutral (the same text suits both students) and
 * never reveal private information: no fares, no exact points. Gaps are rounded to 0.1 km, which the
 * plan allows ("pickup areas approximately 1.1 km apart").
 */
export function explainPlace(
  d: Pick<LegDetails, "leg" | "location" | "destination" | "vehicle"> & {
    /** The fare ranges miss each other by a little (within the tolerance). */
    fareClose?: boolean;
  },
): ExplainLine[] {
  const lines: ExplainLine[] = [];
  const where = d.leg === "TO_NUST" ? "Pickup" : "Drop-off";

  const gap = d.location.gapKm ?? 0;
  if (gap <= TUNING.location.nearKm)
    lines.push({ ok: true, text: `Same ${where.toLowerCase()} area` });
  else lines.push({ ok: true, text: `${where} areas about ${km(gap)} apart` });
  if (!d.location.seekerTravels && d.location.detourKm >= 0.5) {
    lines.push({
      ok: d.location.detourKm < 2,
      text: `Needs a detour of about ${km(d.location.detourKm)}`,
    });
  }

  if (d.destination.sharedPlace) lines.push({ ok: true, text: "Same place at NUST" });
  else if (d.destination.score >= 0.9)
    lines.push({ ok: true, text: "NUST destination compatible" });
  else
    lines.push({
      ok: d.destination.score >= 0.6,
      text: "NUST places are near each other",
    });

  lines.push(
    d.vehicle >= 1
      ? { ok: true, text: "Vehicle preference compatible" }
      : { ok: false, text: "Vehicle differs from the preferred one" },
  );
  // the numbers are private and never shown
  lines.push(
    d.fareClose
      ? { ok: false, text: "Fare ranges are close but do not overlap" }
      : { ok: true, text: "Fare ranges overlap" },
  );
  return lines;
}

/** All lines for a single leg: location, time, destination, vehicle and fare (Part 7 shape). */
export function explainLeg(d: LegDetails): ExplainLine[] {
  const [location, ...rest] = explainPlace(d);
  const lines = [location];
  // keep the detour line next to the location line, then time, then the rest
  const detour = rest[0]?.text.startsWith("Needs a detour") ? [rest.shift()!] : [];
  return [...lines, ...detour, explainTime(d.providerMinutes, d.time), ...rest];
}

/** For a leg that cannot work, a short explanation of why (used for "Return: not compatible"). */
export function explainRejectedLeg(
  leg: Leg,
  why: "TIME" | "LOCATION" | "NO_TIME",
): ExplainLine {
  const label = leg === "TO_NUST" ? "Going to NUST" : "Leaving NUST";
  const text =
    why === "TIME"
      ? `${label}: times are too far apart`
      : why === "LOCATION"
        ? `${label}: areas are too far apart`
        : `${label}: no time on a shared day`;
  return { ok: false, text };
}

export { formatMinutes };
