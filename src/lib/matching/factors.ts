import { NUST_CENTER } from "@/config/app";
import { distanceKm, type LatLng } from "@/lib/geo";
import { fareOverlap } from "./eligibility";
import { TUNING } from "./tuning";
import type { CampusSide, HomeSpot, MatchTrip } from "./types";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number, digits = 4) => Number(n.toFixed(digits));

/**
 * Every factor scores from 0 to 1, where 1 is perfect. Gaps are judged against flexibility with one
 * idea throughout: a gap is fine when the LARGER of the two students' flexibility covers it, because
 * either side can bridge it. Being covered by only one side costs a little more than by both.
 */

// ───────────── Time ─────────────

export type TimeFactor = {
  feasible: boolean;
  score: number;
  diffMinutes: number;
  /** The flexibility that covers the gap (the larger of the two); null means unlimited. */
  coverMinutes: number | null;
};

/** One leg on one day: two times and each student's flexibility (null = as flexible as possible). */
export function timeFactor(
  providerMinutes: number,
  providerFlex: number | null,
  seekerMinutes: number,
  seekerFlex: number | null,
): TimeFactor {
  const diff = Math.abs(providerMinutes - seekerMinutes);
  const anyCover = providerFlex === null || seekerFlex === null;
  const coverMinutes = anyCover ? null : Math.max(providerFlex, seekerFlex);

  if (!anyCover && diff > (coverMinutes as number)) {
    return { feasible: false, score: 0, diffMinutes: diff, coverMinutes };
  }
  if (diff === 0) return { feasible: true, score: 1, diffMinutes: 0, coverMinutes };

  // The smaller flexibility: if even that covers the gap, both sides are comfortable.
  const slack = Math.min(providerFlex ?? Infinity, seekerFlex ?? Infinity);
  const oneSided = diff > slack ? TUNING.time.oneSidedPenalty : 0;

  const t = TUNING.time;
  const window = coverMinutes ?? t.anyWindowMinutes;
  // Comfort: how well the gap sits inside the flexibility (never falls as flexibility grows).
  const comfort = clamp(1 - t.finiteSpread * clamp(diff / window, 0, 1) - oneSided, 0, 1);
  // Closeness: how near the two times really are, whatever the flexibility.
  const closeness = Math.max(t.closenessFloor, 1 - diff / t.closenessMinutes);
  const score = t.closenessWeight * closeness + (1 - t.closenessWeight) * comfort;
  return {
    feasible: true,
    score: round(clamp(score, 0, 1)),
    diffMinutes: diff,
    coverMinutes,
  };
}

// ───────────── Location (home side) ─────────────

/** A spot's reach in metres. Sectors are wide and measured from their centre, so they reach at least that far. */
export function effectiveRadiusM(spot: Pick<HomeSpot, "kind" | "radiusM">): number {
  if (spot.radiusM === null) return Infinity;
  if (spot.radiusM === 0) return 0;
  return spot.kind === "SECTOR"
    ? Math.max(spot.radiusM, TUNING.location.sectorMinRadiusM)
    : spot.radiusM;
}

/** How close a gap is, judged against the reach that covers it. */
export function proximityScore(gapKm: number, coverM: number): number {
  if (gapKm <= TUNING.location.nearKm) return 1;
  const l = TUNING.location;
  const reachKm = Number.isFinite(coverM) ? coverM / 1000 : l.anyReachKm;
  // Comfort: how well the gap sits inside the reach (never falls as the reach grows).
  const comfort = 1 - (1 - l.finiteEdgeScore) * clamp(gapKm / reachKm, 0, 1);
  // Closeness: how near the two spots really are, whatever the reach.
  const closeness = Math.max(l.closenessFloor, 1 - gapKm / l.closenessKm);
  return round(l.closenessWeight * closeness + (1 - l.closenessWeight) * comfort);
}

export type HomePair = {
  provider: HomeSpot;
  seeker: HomeSpot;
  gapKm: number;
  /** Reach that covers the gap (the larger of the two); Infinity for "as far as needed". */
  coverM: number;
  /** True when the seeker's own reach covers the gap, so the seeker goes to the provider. */
  seekerTravels: boolean;
  score: number;
};

/** The best pair of acceptable home spots between a provider and a seeker, or null if none can meet. */
export function bestHomePair(
  providerSpots: HomeSpot[],
  seekerSpots: HomeSpot[],
): HomePair | null {
  let best: HomePair | null = null;
  for (const p of providerSpots) {
    for (const s of seekerSpots) {
      const gapKm = distanceKm(p.point, s.point);
      const pReach = effectiveRadiusM(p);
      const sReach = effectiveRadiusM(s);
      const coverM = Math.max(pReach, sReach);
      if (gapKm * 1000 > coverM) continue;
      const score = proximityScore(gapKm, coverM);
      if (!best || score > best.score || (score === best.score && gapKm < best.gapKm)) {
        best = {
          provider: p,
          seeker: s,
          gapKm,
          coverM,
          seekerTravels: gapKm * 1000 <= sReach,
          score,
        };
      }
    }
  }
  return best;
}

/**
 * Route practicality: the extra distance the provider drives to collect the seeker on the way
 * (provider spot -> seeker spot -> destination, against going straight to the destination).
 * Zero when the seeker travels to the provider. This is a straight-line estimate, not navigation.
 */
export function detourKm(provider: LatLng, seeker: LatLng, destination: LatLng): number {
  return Math.max(
    0,
    distanceKm(provider, seeker) +
      distanceKm(seeker, destination) -
      distanceKm(provider, destination),
  );
}

/** 1 when the seeker is on the way, down to 1 - routeMaxPenalty when the detour is as long as the trip itself. */
export function routeFactor(detour: number, directKm: number): number {
  const ratio = detour / Math.max(directKm, TUNING.location.routeMinDirectKm);
  return round(1 - TUNING.location.routeMaxPenalty * clamp(ratio, 0, 1));
}

export type LocationFactor = {
  feasible: boolean;
  score: number;
  gapKm: number | null;
  detourKm: number;
  seekerTravels: boolean;
  pair: HomePair | null;
};

export function locationFactor(
  provider: MatchTrip,
  seeker: MatchTrip,
  destination: LatLng,
): LocationFactor {
  const pair = bestHomePair(provider.home, seeker.home);
  if (!pair)
    return {
      feasible: false,
      score: 0,
      gapKm: null,
      detourKm: 0,
      seekerTravels: false,
      pair: null,
    };
  const detour = pair.seekerTravels
    ? 0
    : detourKm(pair.provider.point, pair.seeker.point, destination);
  const direct = distanceKm(pair.provider.point, destination);
  return {
    feasible: true,
    score: round(pair.score * routeFactor(detour, direct)),
    gapKm: pair.gapKm,
    detourKm: detour,
    seekerTravels: pair.seekerTravels,
    pair,
  };
}

// ───────────── Destination (campus side) ─────────────

export type DestinationFactor = { score: number; sharedPlace: boolean; point: LatLng };

/**
 * How well the NUST places line up, and the point the trip heads for (used for the route estimate).
 *  - Provider will go anywhere at NUST: the seeker's place is served (1).
 *  - Seeker accepts anywhere, provider named places: fine, slightly lower (0.9).
 *  - Both named: the same place scores 1, otherwise it falls with the distance between them.
 */
export function destinationFactor(
  provider: CampusSide,
  seeker: CampusSide,
): DestinationFactor {
  const t = TUNING.destination;
  if (provider.anywhere) {
    const point =
      !seeker.anywhere && seeker.spots[0] ? seeker.spots[0].point : NUST_CENTER;
    return { score: 1, sharedPlace: false, point };
  }
  if (seeker.anywhere) {
    return {
      score: t.seekerAnywhere,
      sharedPlace: false,
      point: provider.spots[0]?.point ?? NUST_CENTER,
    };
  }
  let best: DestinationFactor | null = null;
  for (const p of provider.spots) {
    for (const s of seeker.spots) {
      const km = distanceKm(p.point, s.point);
      const shared = p.code === s.code;
      const score = shared ? 1 : round(clamp(1 - km / t.nearbyDecayKm, t.nearbyFloor, 1));
      if (!best || score > best.score)
        best = { score, sharedPlace: shared, point: p.point };
    }
  }
  return best ?? { score: t.nearbyFloor, sharedPlace: false, point: NUST_CENTER };
}

// ───────────── Vehicle and fare ─────────────

/** Soft: a vehicle that is not the seeker's preference lowers the score, never excludes. */
export function vehicleFactor(
  vehicleType: MatchTrip["vehicleType"],
  preference: MatchTrip["vehiclePreference"],
): number {
  if (!preference || preference === "EITHER" || !vehicleType) return 1;
  return preference === vehicleType ? 1 : TUNING.vehicleMismatch;
}

/** How much of the narrower fare range the overlap covers (1 = fully inside). 0 when they do not overlap. */
export function fareFactor(
  a: Pick<MatchTrip, "fareMin" | "fareMax">,
  b: Pick<MatchTrip, "fareMin" | "fareMax">,
): number {
  const overlap = fareOverlap(a, b);
  if (!overlap) return 0;
  const narrower = Math.min(a.fareMax - a.fareMin, b.fareMax - b.fareMin);
  if (narrower === 0) return 1; // a single price that falls inside the other range
  return round(clamp((overlap.max - overlap.min) / narrower, 0, 1));
}
