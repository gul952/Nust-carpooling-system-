import { PLACES } from "../../../prisma/seed-data";
import type { Day } from "@/lib/trips/schedule";
import type { CampusSide, HomeSpot, MatchTrip, Slot } from "./types";

/** Builders for tests, using the real seeded place coordinates. */
export const place = (code: string) => {
  const p = PLACES.find((x) => x.code === code);
  if (!p) throw new Error(`no seed place ${code}`);
  return p;
};

export const sector = (
  name: string,
  radiusM: number | null,
  isPrimary = false,
): HomeSpot => {
  const p = place(`SECTOR_${name}`);
  return {
    point: { lat: p.lat, lng: p.lng },
    kind: "SECTOR",
    radiusM,
    isPrimary,
    placeCode: p.code,
  };
};

export const campusAt = (...codes: string[]): CampusSide => ({
  anywhere: false,
  spots: codes.map((c) => ({ code: c, point: { lat: place(c).lat, lng: place(c).lng } })),
});
export const anywhere: CampusSide = { anywhere: true, spots: [] };

/** "08:00" style helper: hours and minutes to minutes since midnight. */
export const at = (h: number, m = 0) => h * 60 + m;

export const slot = (
  day: Day | null,
  going: number | null,
  leaving: number | null,
  goingFlex: number | null = 20,
  leavingFlex: number | null = 20,
): Slot => ({
  day,
  goingMinutes: going,
  leavingMinutes: leaving,
  goingFlexMinutes: going === null ? null : goingFlex,
  leavingFlexMinutes: leaving === null ? null : leavingFlex,
});

const base = (over: Partial<MatchTrip>): MatchTrip => ({
  id: "t",
  studentId: "x",
  gender: "FEMALE",
  accountActive: true,
  status: "ACTIVE",
  role: "OFFER",
  tripType: "REGULAR",
  direction: "BOTH",
  eventName: null,
  eventDate: null,
  slots: [],
  home: [sector("G-13/1", 2000, true)],
  campus: anywhere,
  vehicleType: "CAR",
  vehiclePreference: null,
  seatsAvailable: 2,
  fareMin: 400,
  fareMax: 500,
  ...over,
});

export const providerTrip = (over: Partial<MatchTrip> = {}) =>
  base({ id: "p", studentId: "sp", ...over });
export const seekerTrip = (over: Partial<MatchTrip> = {}) =>
  base({
    id: "k",
    studentId: "sk",
    role: "FIND",
    vehicleType: null,
    vehiclePreference: "CAR",
    seatsAvailable: null,
    fareMin: 350,
    fareMax: 450,
    home: [sector("G-13/2", 2000, true)],
    ...over,
  });
