import { z } from "zod";
import { RADIUS_OPTIONS_M } from "@/config/app";
import { inServiceArea } from "@/lib/geo";
import type { Direction } from "./schedule";

export type Radius = number | "ANY";

export const RADIUS_CHOICES: readonly Radius[] = RADIUS_OPTIONS_M.map((r) =>
  r === null ? "ANY" : r,
);
export const radiusToDb = (r: Radius): number | null => (r === "ANY" ? null : r);
export const radiusFromDb = (n: number | null): Radius => (n === null ? "ANY" : n);
export function radiusLabel(r: Radius): string {
  if (r === "ANY") return "As far as needed";
  return r < 1000 ? `${r} m` : `${r / 1000} km`;
}

/**
 * How locations are stored. A trip has a HOME side (where the student lives) and a CAMPUS side
 * (NUST). Database roles follow the direction of travel:
 *   TO_NUST and BOTH: home = PICKUP, campus = DROPOFF
 *   FROM_NUST:        home = DROPOFF, campus = PICKUP
 * For BOTH the evening leg simply reverses the same places.
 */
export function locationRoles(direction: Direction): {
  home: "PICKUP" | "DROPOFF";
  campus: "PICKUP" | "DROPOFF";
} {
  return direction === "FROM_NUST"
    ? { home: "DROPOFF", campus: "PICKUP" }
    : { home: "PICKUP", campus: "DROPOFF" };
}

// ───────────── Input schema ─────────────

const coord = {
  lat: z
    .number()
    .min(-90)
    .max(90)
    .transform((n) => Math.round(n * 1e5) / 1e5),
  lng: z
    .number()
    .min(-180)
    .max(180)
    .transform((n) => Math.round(n * 1e5) / 1e5),
};
const placeCode = z.string().trim().min(1).max(40);

const anchorSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("SECTOR"), placeCode }),
  z.object({
    kind: z.literal("MAP_POINT"),
    ...coord,
    label: z.string().trim().max(80).optional(),
  }),
  z.object({
    kind: z.literal("CUSTOM"),
    ...coord,
    label: z.string().trim().min(2, "Name your custom place").max(80),
  }),
]);

const radiusSchema = z
  .union([z.number(), z.literal("ANY")])
  .refine(
    (v) => v === "ANY" || (RADIUS_OPTIONS_M as readonly (number | null)[]).includes(v),
    {
      message: "Choose one of the distance options",
    },
  );

export type Anchor = z.output<typeof anchorSchema>;

export type NormalizedLocations = {
  home: { anchor: Anchor | null; radiusM: number | null; regionCodes: string[] };
  campus: { anywhere: boolean; placeCodes: string[] };
};

export const locationsInputSchema = z
  .object({
    home: z.object({
      anchor: anchorSchema.optional(),
      radius: radiusSchema.default(2000),
      regions: z.array(placeCode).max(8, "Choose at most 8 extra sectors").default([]),
    }),
    campus: z.object({
      anywhere: z.boolean(),
      places: z.array(placeCode).max(6, "Choose at most 6 places at NUST").default([]),
    }),
  })
  .superRefine((v, ctx) => {
    const a = v.home.anchor;
    if (a && a.kind !== "SECTOR" && !inServiceArea(a)) {
      ctx.addIssue({
        code: "custom",
        path: ["home", "anchor"],
        message: "Choose a point in the Islamabad / Rawalpindi area.",
      });
    }
    if (!a && v.home.regions.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["home"],
        message:
          "Choose where you start from: a sector, a spot on the map, or a custom place.",
      });
    }
    if (!v.campus.anywhere && v.campus.places.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["campus"],
        message: "Choose where at NUST: anywhere, or specific places.",
      });
    }
  })
  .transform((v): NormalizedLocations => {
    const anchor = v.home.anchor ?? null;
    const anchorSector = anchor?.kind === "SECTOR" ? anchor.placeCode : null;
    return {
      home: {
        anchor,
        // A radius only means something around an anchor point.
        radiusM: anchor ? radiusToDb(v.home.radius) : 0,
        regionCodes: [...new Set(v.home.regions)].filter((c) => c !== anchorSector),
      },
      campus: {
        anywhere: v.campus.anywhere,
        // "Anywhere at NUST" already covers every specific place.
        placeCodes: v.campus.anywhere ? [] : [...new Set(v.campus.places)],
      },
    };
  });

export type LocationsInput = z.input<typeof locationsInputSchema>;

// ───────────── Rows ─────────────

export type PlaceInfo = {
  id: string;
  code: string;
  kind: "SECTOR" | "NUST_GATE" | "NUST_DEPARTMENT" | "NUST_LANDMARK";
  name: string;
};

export type LocationRowData = {
  role: "PICKUP" | "DROPOFF";
  kind:
    | "NUST_GENERAL"
    | "NUST_GATE"
    | "NUST_DEPARTMENT"
    | "NUST_LANDMARK"
    | "SECTOR"
    | "MAP_POINT"
    | "CUSTOM";
  placeId: string | null;
  lat: number | null;
  lng: number | null;
  label: string | null;
  radiusM: number | null;
  isPrimary: boolean;
};

export class LocationRuleError extends Error {}

const CAMPUS_KINDS = new Set(["NUST_GATE", "NUST_DEPARTMENT", "NUST_LANDMARK"]);

/** Turns validated input into database rows, resolving place codes. Pure, so it is unit-tested. */
export function buildLocationRows(
  direction: Direction,
  input: NormalizedLocations,
  placesByCode: ReadonlyMap<string, PlaceInfo>,
): LocationRowData[] {
  const roles = locationRoles(direction);
  const rows: LocationRowData[] = [];

  const sector = (code: string): PlaceInfo => {
    const p = placesByCode.get(code);
    if (!p || p.kind !== "SECTOR") throw new LocationRuleError(`Unknown sector: ${code}`);
    return p;
  };

  const { anchor } = input.home;
  if (anchor) {
    if (anchor.kind === "SECTOR") {
      rows.push({
        role: roles.home,
        kind: "SECTOR",
        placeId: sector(anchor.placeCode).id,
        lat: null,
        lng: null,
        label: null,
        radiusM: input.home.radiusM,
        isPrimary: true,
      });
    } else {
      rows.push({
        role: roles.home,
        kind: anchor.kind,
        placeId: null,
        lat: anchor.lat,
        lng: anchor.lng,
        label: anchor.label || null,
        radiusM: input.home.radiusM,
        isPrimary: true,
      });
    }
  }
  for (const code of input.home.regionCodes) {
    rows.push({
      role: roles.home,
      kind: "SECTOR",
      placeId: sector(code).id,
      lat: null,
      lng: null,
      label: null,
      radiusM: 0,
      isPrimary: false,
    });
  }

  if (input.campus.anywhere) {
    rows.push({
      role: roles.campus,
      kind: "NUST_GENERAL",
      placeId: null,
      lat: null,
      lng: null,
      label: null,
      radiusM: 0,
      isPrimary: false,
    });
  } else {
    for (const code of input.campus.placeCodes) {
      const p = placesByCode.get(code);
      if (!p || !CAMPUS_KINDS.has(p.kind))
        throw new LocationRuleError(`Unknown NUST place: ${code}`);
      rows.push({
        role: roles.campus,
        kind: p.kind as LocationRowData["kind"],
        placeId: p.id,
        lat: null,
        lng: null,
        label: null,
        radiusM: 0,
        isPrimary: false,
      });
    }
  }
  return rows;
}

// ───────────── Display ─────────────

type DisplayRow = Pick<
  LocationRowData,
  "role" | "kind" | "label" | "radiusM" | "isPrimary"
> & {
  place: { name: string } | null;
};

const rowName = (r: DisplayRow): string => {
  if (r.kind === "NUST_GENERAL") return "Anywhere at NUST";
  if (r.place) return r.place.name;
  return r.label || "Pinned location";
};

/** One-line summaries for the trips list: home side and campus side. */
export function describeLocations(
  direction: Direction,
  rows: DisplayRow[],
): { home: string; campus: string } | null {
  if (rows.length === 0) return null;
  const roles = locationRoles(direction);
  const home = rows.filter((r) => r.role === roles.home);
  const campus = rows.filter((r) => r.role === roles.campus);
  const primary = home.find((r) => r.isPrimary);
  const extras = home.filter((r) => !r.isPrimary).map(rowName);
  let homeText = primary ? rowName(primary) : extras.join(", ");
  if (primary && primary.radiusM !== 0) {
    homeText += ` (${primary.radiusM === null ? "any distance" : `within ${radiusLabel(primary.radiusM)}`})`;
  }
  if (primary && extras.length) homeText += ` + ${extras.join(", ")}`;
  return { home: homeText, campus: campus.map(rowName).join(", ") };
}
