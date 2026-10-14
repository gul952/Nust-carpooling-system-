import { locationRoles } from "./locations";
import type { Direction } from "./schedule";

export type TripStep = "SCHEDULE" | "LOCATIONS" | "VEHICLE_FARE";

export const STEP_LABEL: Record<TripStep, string> = {
  SCHEDULE: "Schedule",
  LOCATIONS: "Locations",
  VEHICLE_FARE: "Vehicle and fare",
};

/** Where a student goes to complete a step. */
export const stepHref = (tripId: string, step: TripStep): string =>
  step === "SCHEDULE"
    ? `/trips/${tripId}/edit`
    : step === "LOCATIONS"
      ? `/trips/${tripId}/locations`
      : `/trips/${tripId}/vehicle`;

type TripLike = {
  direction: Direction;
  role: "OFFER" | "FIND";
  schedule: unknown[];
  locations: { role: "PICKUP" | "DROPOFF" }[];
  fareMin: number | null;
  fareMax: number | null;
  vehicleType: string | null;
  totalSeats: number | null;
  seatsAvailable: number | null;
  vehiclePreference: string | null;
};

/**
 * The wizard steps a trip still needs before it can be matched. A trip is "complete" when this is
 * empty. The database enforces the vehicle and fare part independently (a live trip cannot exist
 * without them); the schedule and locations parts are enforced here.
 */
export function tripMissingSteps(t: TripLike): TripStep[] {
  const missing: TripStep[] = [];
  if (t.schedule.length === 0) missing.push("SCHEDULE");

  const roles = locationRoles(t.direction);
  const hasHome = t.locations.some((l) => l.role === roles.home);
  const hasCampus = t.locations.some((l) => l.role === roles.campus);
  if (!hasHome || !hasCampus) missing.push("LOCATIONS");

  const hasFare = t.fareMin !== null && t.fareMax !== null;
  const hasVehicle =
    t.role === "OFFER"
      ? t.vehicleType !== null && t.totalSeats !== null && t.seatsAvailable !== null
      : t.vehiclePreference !== null;
  if (!hasFare || !hasVehicle) missing.push("VEHICLE_FARE");
  return missing;
}
