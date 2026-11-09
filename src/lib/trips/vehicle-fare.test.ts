import { describe, expect, it } from "vitest";
import {
  MAX_CAR_SEATS,
  FARE_TECHNICAL_LIMIT,
  formatFareRange,
  makeVehicleFareSchema,
  vehicleFareCopy,
} from "./vehicle-fare";
import { STEP_LABEL, stepHref, tripMissingSteps } from "./completeness";

const offer = makeVehicleFareSchema("OFFER");
const find = makeVehicleFareSchema("FIND");
const msgs = (schema: typeof offer, input: unknown) => {
  const r = schema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("provider (OFFER)", () => {
  it("accepts the plan's example: a car, 2 seats, Rs. 400-500", () => {
    expect(
      offer.parse({ vehicleType: "CAR", seats: 2, fareMin: 400, fareMax: 500 }),
    ).toEqual({
      vehicleType: "CAR",
      totalSeats: 2,
      vehiclePreference: null,
      fareMin: 400,
      fareMax: 500,
    });
  });
  it("requires a vehicle and seats", () => {
    expect(msgs(offer, { seats: 2, fareMin: 400, fareMax: 500 })).toContain(
      "Choose your vehicle.",
    );
    expect(msgs(offer, { vehicleType: "CAR", fareMin: 400, fareMax: 500 })).toContain(
      "Choose how many seats you can offer.",
    );
  });
  it("lets a motorbike carry exactly one passenger", () => {
    expect(
      offer.safeParse({ vehicleType: "MOTORBIKE", seats: 1, fareMin: 200, fareMax: 300 })
        .success,
    ).toBe(true);
    expect(
      msgs(offer, { vehicleType: "MOTORBIKE", seats: 2, fareMin: 200, fareMax: 300 }),
    ).toContain("A motorbike carries one passenger.");
  });
  it("limits a car's passenger seats", () => {
    expect(
      offer.safeParse({
        vehicleType: "CAR",
        seats: MAX_CAR_SEATS,
        fareMin: 1,
        fareMax: 2,
      }).success,
    ).toBe(true);
    expect(
      msgs(offer, {
        vehicleType: "CAR",
        seats: MAX_CAR_SEATS + 1,
        fareMin: 1,
        fareMax: 2,
      }).join(),
    ).toMatch(/at most 6/);
    expect(
      offer.safeParse({ vehicleType: "CAR", seats: 0, fareMin: 1, fareMax: 2 }).success,
    ).toBe(false);
  });
  it("rejects a vehicle preference", () => {
    expect(
      msgs(offer, {
        vehicleType: "CAR",
        seats: 2,
        vehiclePreference: "CAR",
        fareMin: 1,
        fareMax: 2,
      }).join(),
    ).toMatch(/doesn't choose/);
  });
});

describe("seeker (FIND)", () => {
  it("accepts a preference and the plan's fare range", () => {
    expect(
      find.parse({ vehiclePreference: "EITHER", fareMin: 350, fareMax: 450 }),
    ).toEqual({
      vehicleType: null,
      totalSeats: null,
      vehiclePreference: "EITHER",
      fareMin: 350,
      fareMax: 450,
    });
  });
  it("requires a preference, and accepts all three", () => {
    expect(msgs(find, { fareMin: 350, fareMax: 450 })).toContain(
      "Choose the vehicle you prefer.",
    );
    for (const p of ["CAR", "MOTORBIKE", "EITHER"])
      expect(
        find.safeParse({ vehiclePreference: p, fareMin: 1, fareMax: 2 }).success,
      ).toBe(true);
  });
  it("rejects provider fields", () => {
    expect(
      msgs(find, {
        vehiclePreference: "CAR",
        vehicleType: "CAR",
        seats: 2,
        fareMin: 1,
        fareMax: 2,
      }).join(),
    ).toMatch(/no vehicle or seats/);
  });
});

describe("fare range", () => {
  it("allows equal min and max and a free ride (0)", () => {
    expect(
      offer.safeParse({ vehicleType: "CAR", seats: 2, fareMin: 400, fareMax: 400 })
        .success,
    ).toBe(true);
    expect(
      offer.safeParse({ vehicleType: "CAR", seats: 2, fareMin: 0, fareMax: 0 }).success,
    ).toBe(true);
  });
  it("rejects a highest fare below the lowest", () => {
    expect(
      msgs(offer, { vehicleType: "CAR", seats: 2, fareMin: 500, fareMax: 400 }),
    ).toContain("The highest fare can't be lower than the lowest fare.");
  });
  it("rejects negative, fractional and absurd fares", () => {
    const b = { vehicleType: "CAR", seats: 2 };
    expect(msgs(offer, { ...b, fareMin: -1, fareMax: 5 }).join()).toMatch(/negative/);
    expect(msgs(offer, { ...b, fareMin: 10.5, fareMax: 20 }).join()).toMatch(
      /whole number/,
    );
    expect(
      msgs(offer, { ...b, fareMin: 1, fareMax: FARE_TECHNICAL_LIMIT + 1 }).join(),
    ).toMatch(/too large/);
  });
  it("has no business cap on fares, only the technical one", () => {
    const b = { vehicleType: "CAR", seats: 2 };
    expect(msgs(offer, { ...b, fareMin: 0, fareMax: 0 })).toEqual([]);
    expect(msgs(offer, { ...b, fareMin: 20_000, fareMax: 250_000 })).toEqual([]);
    expect(msgs(offer, { ...b, fareMin: 1, fareMax: FARE_TECHNICAL_LIMIT })).toEqual([]);
  });
  it("formats ranges", () => {
    expect(formatFareRange(400, 500)).toBe("Rs. 400 – 500");
    expect(formatFareRange(400, 400)).toBe("Rs. 400");
    expect(formatFareRange(1000, 12000)).toBe("Rs. 1,000 – 12,000");
  });
});

describe("wording is personalised", () => {
  it("uses the plan's labels for each side", () => {
    expect(vehicleFareCopy("OFFER").minLabel).toBe("Lowest fare you'd accept");
    expect(vehicleFareCopy("OFFER").maxLabel).toBe("Highest fare you'd like");
    expect(vehicleFareCopy("FIND").minLabel).toBe(
      "Lowest fare you'd be comfortable paying",
    );
    expect(vehicleFareCopy("FIND").maxLabel).toBe("Most you're willing to pay");
    expect(vehicleFareCopy("FIND").seatsHint).toMatch(/preference, not a requirement/);
  });
});

describe("tripMissingSteps", () => {
  const complete = {
    direction: "TO_NUST" as const,
    role: "OFFER" as const,
    schedule: [{}],
    locations: [{ role: "PICKUP" as const }, { role: "DROPOFF" as const }],
    fareMin: 400,
    fareMax: 500,
    vehicleType: "CAR",
    totalSeats: 2,
    seatsAvailable: 2,
    vehiclePreference: null,
  };
  it("is empty for a complete trip", () => {
    expect(tripMissingSteps(complete)).toEqual([]);
  });
  it("lists exactly what is missing, in wizard order", () => {
    expect(
      tripMissingSteps({
        ...complete,
        schedule: [],
        locations: [],
        fareMin: null,
        fareMax: null,
        vehicleType: null,
        totalSeats: null,
        seatsAvailable: null,
      }),
    ).toEqual(["SCHEDULE", "LOCATIONS", "VEHICLE_FARE"]);
    expect(tripMissingSteps({ ...complete, fareMin: null, fareMax: null })).toEqual([
      "VEHICLE_FARE",
    ]);
    expect(tripMissingSteps({ ...complete, vehicleType: null })).toEqual([
      "VEHICLE_FARE",
    ]);
  });
  it("needs both a home side and a campus side, interpreted by direction", () => {
    expect(tripMissingSteps({ ...complete, locations: [{ role: "PICKUP" }] })).toEqual([
      "LOCATIONS",
    ]);
    expect(tripMissingSteps({ ...complete, locations: [{ role: "DROPOFF" }] })).toEqual([
      "LOCATIONS",
    ]);
    // Leaving NUST swaps the roles but the requirement is the same: one row on each side.
    expect(
      tripMissingSteps({
        ...complete,
        direction: "FROM_NUST",
        locations: [{ role: "PICKUP" }, { role: "DROPOFF" }],
      }),
    ).toEqual([]);
  });
  it("accepts a seeker with just a preference and a fare", () => {
    expect(
      tripMissingSteps({
        ...complete,
        role: "FIND",
        vehicleType: null,
        totalSeats: null,
        seatsAvailable: null,
        vehiclePreference: "EITHER",
      }),
    ).toEqual([]);
    expect(
      tripMissingSteps({
        ...complete,
        role: "FIND",
        vehicleType: null,
        totalSeats: null,
        seatsAvailable: null,
        vehiclePreference: null,
      }),
    ).toEqual(["VEHICLE_FARE"]);
  });
  it("labels steps and links to them", () => {
    expect(STEP_LABEL.VEHICLE_FARE).toBe("Vehicle and fare");
    expect(stepHref("t1", "SCHEDULE")).toBe("/trips/t1/edit");
    expect(stepHref("t1", "LOCATIONS")).toBe("/trips/t1/locations");
    expect(stepHref("t1", "VEHICLE_FARE")).toBe("/trips/t1/vehicle");
  });
});
