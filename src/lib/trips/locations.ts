import { z } from "zod";
import { RADIUS_OPTIONS_M } from "@/config/app";
import { inServiceArea } from "@/lib/geo";
import type { Direction } from "./schedule";

export type Radius = number | "ANY";

/**
 * There is always some flexibility: a distance is never below 100 m. Map pins are only accurate
 * to about 10-30 m, so anything smaller would be false precision.
 */
export const MIN_RADIUS_M = 100;
export const MAX_RADIUS_M = 30_000;

export const RADIUS_CHOICES: readonly Radius[] = RADIUS_OPTIONS_M.map((r) =>
  r === null ? "ANY" : r,
);
export const radiusToDb = (r: Radius): number | null => (r === "ANY" ? null : r);
export const radiusFromDb = (n: number | null): Radius => (n === null ? "ANY" : n);

export function radiusLabel(r: Radius): string {
  if (r === "ANY") return "As far as needed";
  return r < 1000 ? `${r} m` : `${Number((r / 1000).toFixed(2))} km`;
}

/**
 * Parses a typed distance such as "150 m", "1.5 km", "2km", "300" or "2,5". With no unit, a
 * number under 100 is read as kilometres and anything else as metres ("2" = 2 km, "150" = 150 m).
 * Returns metres, or null if the text is not a distance.
 */
export function parseDistance(text: string): number | null {
  const m =
    /^\s*(\d+(?:[.,]\d+)?)\s*(km|kms|kilometers?|kilometres?|m|meters?|metres?)?\s*$/i.exec(
      text,
    );
  if (!m) return null;
  const value = Number(m[1].replace(",", "."));
  const unit = (m[2] ?? "").toLowerCase();
  const metres = unit.startsWith("k")
    ? value * 1000
    : unit
      ? value
      : value < 100
        ? value * 1000
        : value;
  return Math.round(metres);
}

/**
 * A rough time for a distance, to make it tangible. Straight-line distance is stretched by 1.3 for
 * real streets; walking is about 80 m/min and city driving about 25 km/h. Seekers see walking time
 * for short distances, providers always see driving time. Returns null for "as far as needed".
 */
export function travelHint(side: "OFFER" | "FIND", radius: Radius): string | null {
  if (radius === "ANY" || radius <= 0) return null;
  const street = radius * 1.3;
  if (side === "FIND" && radius <= 2000)
    return `about ${Math.max(1, Math.round(street / 80))} min walk`;
  return `about ${Math.max(1, Math.round(street / 417))} min ${side === "FIND" ? "by car" : "drive"}`;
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

const radiusSchema = z.union([z.number(), z.literal("ANY")]).superRefine((v, ctx) => {
  if (v === "ANY") return;
  if (!Number.isInteger(v)) {
    ctx.addIssue({
      code: "custom",
      message: "Enter the distance as a whole number of metres.",
    });
  } else if (v < MIN_RADIUS_M) {
    ctx.addIssue({
      code: "custom",
      message:
        "The distance must be at least 100 m, so there is always some flexibility.",
    });
  } else if (v > MAX_RADIUS_M) {
    ctx.addIssue({
      code: "custom",
      message: "The distance can be at most 30 km. Choose 'As far as needed' for more.",
    });
  }
});

export type Anchor = z.output<typeof anchorSchema>;

/** EXACT: only the chosen sectors. RADIUS: the same distance is applied around each chosen sector. */
export type RegionMode = "EXACT" | "RADIUS";

export type NormalizedLocations = {
  home: {
    anchor: Anchor | null;
    /** Distance around the anchor (NULL = as far as needed, 0 when there is no anchor). */
    radiusM: number | null;
    regionCodes: string[];
    /** Distance around each extra sector: 0 = only that sector, otherwise the chosen distance. */
    regionRadiusM: number | null;
  };
  campus: { anywhere: boolean; placeCodes: string[] };
};

export const locationsInputSchema = z
  .object({
    home: z.object({
      anchor: anchorSchema.optional(),
      radius: radiusSchema.default(2000),
      regions: z.array(placeCode).max(8, "Choose at most 8 extra sectors").default([]),
      regionMode: z.enum(["EXACT", "RADIUS"]).default("EXACT"),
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
    const distance = radiusToDb(v.home.radius);
    return {
      home: {
        anchor,
        // A distance only means something around an anchor point.
        radiusM: anchor ? distance : 0,
        regionCodes: [...new Set(v.home.regions)].filter((c) => c !== anchorSector),
        regionRadiusM: v.home.regionMode === "RADIUS" ? distance : 0,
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
      radiusM: input.home.regionRadiusM,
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

const within = (radiusM: number | null) =>
  radiusM === null ? "any distance" : `within ${radiusLabel(radiusM)}`;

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
  const extras = home.filter((r) => !r.isPrimary);
  const extraNames = extras.map(rowName).join(", ");
  const extraSuffix =
    extras.length && extras[0].radiusM !== 0
      ? ` (each ${within(extras[0].radiusM)})`
      : "";

  let homeText = primary ? rowName(primary) : extraNames + extraSuffix;
  if (primary && primary.radiusM !== 0) homeText += ` (${within(primary.radiusM)})`;
  if (primary && extras.length) homeText += ` + ${extraNames}${extraSuffix}`;
  return { home: homeText, campus: campus.map(rowName).join(", ") };
}
