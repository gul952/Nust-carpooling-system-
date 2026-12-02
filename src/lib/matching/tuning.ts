/**
 * Tunable numbers for the matching engine, in one place. The factor WEIGHTS (35/30/20/10/5) live in
 * src/config/app.ts. Everything here shapes how a single factor falls from 1 (perfect) towards 0.
 */
export const TUNING = {
  location: {
    /** A gap this small (km) counts as the same place. */
    nearKm: 0.3,
    /** A sector is about a kilometre wide and measured from its centre, so a non-zero distance around one is at least this (metres). */
    sectorMinRadiusM: 500,
    /** Score at the very edge of a finite distance: close is better, but being within reach is still good. */
    finiteEdgeScore: 0.5,
    /**
     * "As far as needed" is scored as a very large finite reach (the 30 km maximum), so being more
     * flexible never makes a match score lower.
     */
    anyReachKm: 30,
    /**
     * Practicality: besides fitting inside the students' flexibility ("comfort"), the real gap matters.
     * The location score is a blend: closenessWeight x closeness + (1 - closenessWeight) x comfort.
     * Closeness falls linearly with the gap over closenessKm, down to closenessFloor.
     */
    closenessWeight: 0.5,
    closenessKm: 10,
    closenessFloor: 0.2,
    /** Route: the provider's extra distance to collect the seeker, relative to the trip's direct length. */
    routeMaxPenalty: 0.4,
    routeMinDirectKm: 2,
  },
  time: {
    /** Across the flexibility window the score falls by this much (finite windows). */
    finiteSpread: 0.2,
    /** Extra penalty when only one side's flexibility covers the difference. */
    oneSidedPenalty: 0.1,
    /** "As flexible as possible" is scored as a very large finite window (8 hours), for the same reason. */
    anyWindowMinutes: 480,
    /** The same blend for time: how close the two times really are, not only whether flexibility covers them. */
    closenessWeight: 0.5,
    closenessMinutes: 90,
    closenessFloor: 0.3,
  },
  destination: {
    /** The seeker accepts anywhere at NUST and the provider has named places. */
    seekerAnywhere: 0.9,
    /** Different named places: score falls with the distance between them over this many km. */
    nearbyDecayKm: 1.5,
    nearbyFloor: 0.3,
  },
  /** A vehicle that differs from the seeker's preference. */
  vehicleMismatch: 0.4,
  /**
   * Coverage: the share of the seeker's wanted (day, direction) trips that work. The WHOLE score is
   * multiplied by floor + (1 - floor) x coverage, so a pair that serves half of what you need ranks
   * clearly below one that serves all of it, but still counts.
   */
  coverageFloor: 0.6,
  /** A pair has to cover at least this share of what the seeker wants to be listed as "Suggested". */
  suggestedMinCoverage: 0.5,
  /** Fare ranges this many rupees apart still count as close enough to discuss (the score loses the fare points). */
  fareToleranceRs: 50,
  /** Percentage points added when both students are going to the same event (capped at 100). */
  sameEventBonus: 5,
  /** Labels for a leg's score. */
  strength: { strong: 85, good: 70, fair: 50 },
} as const;
