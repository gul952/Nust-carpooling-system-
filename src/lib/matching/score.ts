import { SCORE_WEIGHTS } from "@/config/app";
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
 * The compatibility percentage: each factor (0 to 1) times its weight (35/30/20/10/5, see
 * src/config/app.ts). Gender is not here: it is a hard filter, never a score.
 */
export function weightedScore(f: Factors): number {
  const total = Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
  const raw =
    clamp01(f.location) * SCORE_WEIGHTS.location +
    clamp01(f.time) * SCORE_WEIGHTS.time +
    clamp01(f.destination) * SCORE_WEIGHTS.destination +
    clamp01(f.vehicle) * SCORE_WEIGHTS.vehicle +
    clamp01(f.fare) * SCORE_WEIGHTS.fare;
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

/**
 * Short, plain lines that say why a pair scored the way it did. They are neutral (the same text suits
 * both students) and never reveal private information: no fares, no exact points. Gaps are rounded
 * to 0.1 km, which the plan allows ("pickup areas approximately 1.1 km apart").
 */
export function explainLeg(d: LegDetails): ExplainLine[] {
  const lines: ExplainLine[] = [];
  const where = d.leg === "TO_NUST" ? "Pickup" : "Drop-off";
  const day = partOfDay(d.providerMinutes);

  // Location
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

  // Time
  lines.push(
    d.time.diffMinutes === 0
      ? { ok: true, text: `${day} times match exactly` }
      : {
          ok: true,
          text: `${day} times ${minutesText(d.time.diffMinutes)} apart, within your flexibility`,
        },
  );

  // Destination
  if (d.destination.sharedPlace) lines.push({ ok: true, text: "Same place at NUST" });
  else if (d.destination.score >= 0.9)
    lines.push({ ok: true, text: "NUST destination compatible" });
  else
    lines.push({
      ok: d.destination.score >= 0.6,
      text: "NUST places are near each other",
    });

  // Vehicle and fare (fare numbers are private and never shown)
  lines.push(
    d.vehicle >= 1
      ? { ok: true, text: "Vehicle preference compatible" }
      : { ok: false, text: "Vehicle differs from the preferred one" },
  );
  lines.push({ ok: true, text: "Fare ranges overlap" });
  return lines;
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
