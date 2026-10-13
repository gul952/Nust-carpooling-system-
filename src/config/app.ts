/**
 * Single source of truth for constants taken from the project plan.
 * Matching weights live here so they can be tuned without touching logic.
 */

export const APP_NAME = "NUST Carpool";

/** Plan section 26: starting weights, must sum to 100. */
export const SCORE_WEIGHTS = {
  location: 35,
  time: 30,
  destination: 20,
  vehicle: 10,
  fare: 5,
} as const;

/** Plan section 19: selectable time flexibility, in minutes. null = "as much as possible". */
export const TIME_FLEXIBILITY_OPTIONS = [0, 10, 20, 30, 40, 60, null] as const;

/** Plan section 14 (200 m added at the owner's request): quick-pick radius options in metres. null = "as much as possible". */
export const RADIUS_OPTIONS_M = [200, 500, 1000, 2000, 3000, 5000, 10000, null] as const;

export const GENDERS = ["MALE", "FEMALE"] as const;
export const DEGREE_LEVELS = ["BACHELORS", "MASTERS"] as const;
export const VEHICLE_TYPES = ["CAR", "MOTORBIKE"] as const;
export const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

/**
 * Plan section 8 and Part 2 note: allowed university email domains are config,
 * not code. A domain matches if the email host equals it or ends with ".<domain>".
 */
export const ALLOWED_EMAIL_DOMAINS = ["nust.edu.pk", "seecs.edu.pk"] as const;

/** NUST H-12 campus centre (midpoint of the mapped gates), default map centre. */
export const NUST_CENTER = { lat: 33.6445, lng: 72.9925 } as const;
