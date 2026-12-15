import { z } from "zod";

export type Side = "OFFER" | "FIND";
export type VehicleType = "CAR" | "MOTORBIKE";
export type VehiclePreference = "CAR" | "MOTORBIKE" | "EITHER";

/**
 * Fares are whole rupees: what the student will pay (seeker) or is willing to receive (provider).
 * There is deliberately no business limit. This only keeps the number inside the database column
 * (a 32-bit integer) so a typo can never cause a server error.
 */
export const FARE_TECHNICAL_LIMIT = 2_000_000_000;
/** Passenger seats offered on a car (the driver is not counted). The database allows up to 8. */
export const MAX_CAR_SEATS = 6;

export type NormalizedVehicleFare = {
  vehicleType: VehicleType | null;
  totalSeats: number | null;
  vehiclePreference: VehiclePreference | null;
  fareMin: number;
  fareMax: number;
};

const fare = z
  .number()
  .int("Enter the fare as a whole number of rupees.")
  .min(0, "A fare can't be negative.")
  .max(FARE_TECHNICAL_LIMIT, "That number is too large. Check the amount.");

const base = z.object({
  vehicleType: z.enum(["CAR", "MOTORBIKE"]).nullish(),
  seats: z.number().int().min(1).max(8).nullish(),
  vehiclePreference: z.enum(["CAR", "MOTORBIKE", "EITHER"]).nullish(),
  fareMin: fare,
  fareMax: fare,
});

export type VehicleFareInput = z.input<typeof base>;

/**
 * The vehicle and fare rules depend on which side the trip is on:
 *  - OFFER: a vehicle and the passenger seats on offer (a motorbike carries exactly one passenger).
 *  - FIND: a vehicle preference only. It is a soft preference, never a requirement.
 * Both sides give a private fare range (lowest to highest).
 */
export function makeVehicleFareSchema(role: Side) {
  return base
    .superRefine((v, ctx) => {
      const add = (path: string, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });
      if (role === "OFFER") {
        if (!v.vehicleType) add("vehicleType", "Choose your vehicle.");
        if (v.vehiclePreference)
          add("vehiclePreference", "A provider doesn't choose a vehicle preference.");
        if (v.seats == null) add("seats", "Choose how many seats you can offer.");
        else if (v.vehicleType === "MOTORBIKE" && v.seats !== 1)
          add("seats", "A motorbike carries one passenger.");
        else if (v.vehicleType === "CAR" && v.seats > MAX_CAR_SEATS) {
          add("seats", `A car can offer at most ${MAX_CAR_SEATS} passenger seats.`);
        }
      } else {
        if (!v.vehiclePreference)
          add("vehiclePreference", "Choose the vehicle you prefer.");
        if (v.vehicleType || v.seats != null)
          add("vehicleType", "A ride request has no vehicle or seats.");
      }
      if (v.fareMax < v.fareMin)
        add("fareMax", "The highest fare can't be lower than the lowest fare.");
    })
    .transform((v): NormalizedVehicleFare => ({
      vehicleType: role === "OFFER" ? (v.vehicleType ?? null) : null,
      totalSeats: role === "OFFER" ? (v.seats ?? null) : null,
      vehiclePreference: role === "FIND" ? (v.vehiclePreference ?? null) : null,
      fareMin: v.fareMin,
      fareMax: v.fareMax,
    }));
}

export const formatRs = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;
export const formatFareRange = (min: number, max: number) =>
  min === max ? formatRs(min) : `${formatRs(min)} – ${n(max)}`;
const n = (x: number) => x.toLocaleString("en-US");

// ───────────── Wording, personalised to the side ─────────────

export function vehicleFareCopy(role: Side) {
  if (role === "OFFER") {
    return {
      vehicleTitle: "Your vehicle",
      seatsLabel: "Seats available for passengers",
      seatsHint: "Not counting yourself. When all seats are taken you are shown as full.",
      fareTitle: "Your fare range",
      fareHelp:
        "What you would like to receive from each passenger for one ride. You agree the final amount together by email.",
      minLabel: "Lowest fare you'd accept",
      maxLabel: "Highest fare you'd like",
    };
  }
  return {
    vehicleTitle: "Vehicle you prefer",
    seatsLabel: "",
    seatsHint:
      "A preference, not a requirement. Other vehicles can still match, with a lower score.",
    fareTitle: "Your fare range",
    fareHelp:
      "What you would pay the driver for one ride. You agree the final amount together by email.",
    minLabel: "Lowest fare you'd be comfortable paying",
    maxLabel: "Most you're willing to pay",
  };
}

export const FARE_PRIVACY_NOTE =
  "Anonymous cards never show your fare; we use it to check that your ranges overlap. Once you and another student both accept, you each see the other's range so you can agree a price.";
/** One line under the fare heading, worded for the side the student is on. */
export function fareUnitNote(role: "OFFER" | "FIND"): string {
  return role === "OFFER"
    ? "What you would like to receive per ride. Enter your lowest and your highest."
    : "What you would pay per ride. Enter your lowest and your highest.";
}
