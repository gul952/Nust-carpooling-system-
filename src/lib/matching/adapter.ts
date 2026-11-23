import { modeAllows } from "@/lib/profile/mode";
import { locationRoles } from "@/lib/trips/locations";
import type { Direction } from "@/lib/trips/schedule";
import { isValidRanking, weightsFromRanking } from "./priorities";
import type { CampusSide, HomeSpot, MatchTrip, Slot } from "./types";

/**
 * The shape of a trip row (with its student, schedule and locations) that the matching code reads
 * from the database. Keeping it structural lets the adapter stay a pure function that is easy to test.
 */
export type MatchRow = {
  id: string;
  studentId: string;
  role: "OFFER" | "FIND";
  tripType: "REGULAR" | "ONE_TIME";
  direction: Direction;
  status: "DRAFT" | "ACTIVE" | "INACTIVE";
  eventName: string | null;
  eventDate: Date | null;
  vehicleType: "CAR" | "MOTORBIKE" | null;
  vehiclePreference: "CAR" | "MOTORBIKE" | "EITHER" | null;
  seatsAvailable: number | null;
  fareMin: number | null;
  fareMax: number | null;
  student: {
    gender: "MALE" | "FEMALE";
    accountStatus: "ACTIVE" | "INACTIVE" | "REMOVED";
    emailVerifiedAt: Date | null;
    /** What the student chose in their profile. A trip on a side it closes is never matched. */
    mode?: "OFFER" | "FIND" | "EITHER" | null;
    /** What matters most to them, best first. Empty or missing = the site's default weights. */
    matchPriorities?: string[];
    departmentCode: string;
    batch: number;
    degreeLevel: "BACHELORS" | "MASTERS";
    department: { name: string };
  };
  schedule: Slot[];
  locations: {
    role: "PICKUP" | "DROPOFF";
    kind: string;
    lat: number | null;
    lng: number | null;
    radiusM: number | null;
    isPrimary: boolean;
    place: { code: string; kind: string; lat: number; lng: number; name: string } | null;
  }[];
};

const isoDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Pakistan Standard Time is UTC+5 all year (no daylight saving). */
const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Today's date in Pakistan as YYYY-MM-DD. */
export function todayInPakistan(now: Date = new Date()): string {
  return new Date(now.getTime() + PKT_OFFSET_MS).toISOString().slice(0, 10);
}

/** True once the day of a one-time trip is over (the event day itself still counts as today). */
export function eventHasPassed(eventDate: Date | null, now: Date = new Date()): boolean {
  if (!eventDate) return false;
  return eventDate.toISOString().slice(0, 10) < todayInPakistan(now);
}

/**
 * Database row to engine input. Returns null for a trip the engine cannot use: no fare, no home or
 * campus location yet (so incomplete trips are never matched), a one-time trip whose day has
 * already passed (so finished events stop appearing), or a trip on a side the student's profile
 * no longer offers (someone who switched to "Offer a ride" stops being found as a rider).
 */
export function toMatchTrip(row: MatchRow, now: Date = new Date()): MatchTrip | null {
  if (!modeAllows(row.student.mode, row.role)) return null;
  if (row.fareMin === null || row.fareMax === null) return null;
  if (row.tripType === "ONE_TIME" && eventHasPassed(row.eventDate, now)) return null;
  const roles = locationRoles(row.direction);

  const home: HomeSpot[] = [];
  for (const l of row.locations.filter((x) => x.role === roles.home)) {
    if (l.kind === "SECTOR" && l.place) {
      home.push({
        point: { lat: l.place.lat, lng: l.place.lng },
        kind: "SECTOR",
        radiusM: l.radiusM,
        isPrimary: l.isPrimary,
        placeCode: l.place.code,
      });
    } else if (
      (l.kind === "MAP_POINT" || l.kind === "CUSTOM") &&
      l.lat !== null &&
      l.lng !== null
    ) {
      home.push({
        point: { lat: l.lat, lng: l.lng },
        kind: l.kind,
        radiusM: l.radiusM,
        isPrimary: l.isPrimary,
        placeCode: null,
      });
    }
  }

  const campusRows = row.locations.filter((x) => x.role === roles.campus);
  const campus: CampusSide = {
    anywhere: campusRows.some((l) => l.kind === "NUST_GENERAL"),
    spots: campusRows.flatMap((l) =>
      l.place
        ? [{ code: l.place.code, point: { lat: l.place.lat, lng: l.place.lng } }]
        : [],
    ),
  };
  if (home.length === 0 || (!campus.anywhere && campus.spots.length === 0)) return null;

  return {
    id: row.id,
    studentId: row.studentId,
    gender: row.student.gender,
    accountActive:
      row.student.accountStatus === "ACTIVE" && row.student.emailVerifiedAt !== null,
    status: row.status,
    role: row.role,
    tripType: row.tripType,
    direction: row.direction,
    eventName: row.eventName,
    eventDate: isoDate(row.eventDate),
    slots: row.schedule.map((s) => ({
      day: s.day,
      goingMinutes: s.goingMinutes,
      leavingMinutes: s.leavingMinutes,
      goingFlexMinutes: s.goingFlexMinutes,
      leavingFlexMinutes: s.leavingFlexMinutes,
    })),
    home,
    campus,
    vehicleType: row.vehicleType,
    vehiclePreference: row.vehiclePreference,
    seatsAvailable: row.seatsAvailable,
    fareMin: row.fareMin,
    fareMax: row.fareMax,
    ...(isValidRanking(row.student.matchPriorities)
      ? { weights: weightsFromRanking(row.student.matchPriorities) }
      : {}),
  };
}
