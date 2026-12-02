import type { LatLng } from "@/lib/geo";
import type { Day, Direction } from "@/lib/trips/schedule";
import type { Weights } from "./priorities";

/**
 * Plain data the matching engine works on. It has no database or network access, so every rule is
 * a pure function that can be tested exhaustively. An adapter (Part 9) turns database rows into these.
 */

export type Slot = {
  /** null for one-time trips. */
  day: Day | null;
  goingMinutes: number | null;
  leavingMinutes: number | null;
  /** 0 = exact time, N = +/- N minutes, null = as flexible as possible. */
  goingFlexMinutes: number | null;
  leavingFlexMinutes: number | null;
};

/** A place on the student's home side. The coordinate is a sector centre or a private pin. */
export type HomeSpot = {
  point: LatLng;
  kind: "SECTOR" | "MAP_POINT" | "CUSTOM";
  /** 0 = exactly this place, N metres, null = as far as needed. */
  radiusM: number | null;
  isPrimary: boolean;
  /** Stable id for sectors, so two students in the same sector are recognised. */
  placeCode: string | null;
};

export type CampusSpot = { code: string; point: LatLng };
export type CampusSide = { anywhere: boolean; spots: CampusSpot[] };

export type MatchTrip = {
  id: string;
  studentId: string;
  gender: "MALE" | "FEMALE";
  accountActive: boolean;
  status: "DRAFT" | "ACTIVE" | "INACTIVE";
  role: "OFFER" | "FIND";
  tripType: "REGULAR" | "ONE_TIME";
  direction: Direction;
  eventName: string | null;
  /** YYYY-MM-DD for one-time trips. */
  eventDate: string | null;
  slots: Slot[];
  home: HomeSpot[];
  campus: CampusSide;
  vehicleType: "CAR" | "MOTORBIKE" | null;
  vehiclePreference: "CAR" | "MOTORBIKE" | "EITHER" | null;
  seatsAvailable: number | null;
  fareMin: number;
  fareMax: number;
  /** The owner's score weights, from their ranking of what matters most. Missing = the site defaults. */
  weights?: Weights;
};

export type Leg = "TO_NUST" | "FROM_NUST";
