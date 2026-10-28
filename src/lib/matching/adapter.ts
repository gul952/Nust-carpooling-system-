import { locationRoles } from "@/lib/trips/locations";
import type { Direction } from "@/lib/trips/schedule";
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

/**
 * Database row to engine input. Returns null for a trip the engine cannot use (no fare, or no
 * home or campus location yet), so incomplete trips are never matched.
 */
export function toMatchTrip(row: MatchRow): MatchTrip | null {
  if (row.fareMin === null || row.fareMax === null) return null;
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
  };
}
