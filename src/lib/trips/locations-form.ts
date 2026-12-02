import {
  RADIUS_CHOICES,
  parseDistance,
  locationRoles,
  radiusFromDb,
  type LocationsInput,
  type Radius,
  type RegionMode,
} from "./locations";
import type { Direction } from "./schedule";

export type AnchorKind = "SECTOR" | "MAP_POINT" | "CUSTOM";

export type LocationsFormState = {
  anchorKind: AnchorKind;
  sectorCode: string;
  pin: { lat: number; lng: number } | null;
  label: string;
  /** A quick-pick distance (or "ANY"). Ignored while `customText` is set. */
  radius: Radius;
  /** Text the student typed for a custom distance ("150 m", "1.5 km"); null when a quick pick is used. */
  customText: string | null;
  regions: string[];
  /** Only the chosen sectors, or the same distance around each of them. */
  regionMode: RegionMode;
  anywhere: boolean;
  campusPlaces: string[];
};

export function emptyLocationsState(): LocationsFormState {
  return {
    anchorKind: "SECTOR",
    sectorCode: "",
    pin: null,
    label: "",
    radius: 2000,
    customText: null,
    regions: [],
    regionMode: "EXACT",
    anywhere: true,
    campusPlaces: [],
  };
}

/** The distance the form currently describes, in the API's terms. An unreadable custom value becomes 0, which validation rejects with a clear message. */
export function effectiveRadius(
  s: Pick<LocationsFormState, "radius" | "customText">,
): Radius {
  if (s.customText === null) return s.radius;
  return parseDistance(s.customText) ?? 0;
}

/** Form state to the API payload. An unfilled anchor is simply omitted (sectors-only trips). */
export function stateToLocationsPayload(s: LocationsFormState): LocationsInput {
  let anchor: NonNullable<LocationsInput["home"]["anchor"]> | undefined;
  if (s.anchorKind === "SECTOR" && s.sectorCode)
    anchor = { kind: "SECTOR", placeCode: s.sectorCode };
  else if (s.anchorKind !== "SECTOR" && s.pin) {
    // One "custom place" choice: a pin that has a name (a searched place) is saved as a named custom
    // place, a bare pin (map tap, coordinates, current location) as a plain map point.
    const label = s.label.trim();
    anchor = label
      ? { kind: "CUSTOM", lat: s.pin.lat, lng: s.pin.lng, label }
      : { kind: "MAP_POINT", lat: s.pin.lat, lng: s.pin.lng };
  }
  return {
    home: {
      ...(anchor ? { anchor } : {}),
      radius: effectiveRadius(s),
      regions: s.regions,
      regionMode: s.regionMode,
    },
    campus: { anywhere: s.anywhere, places: s.anywhere ? [] : s.campusPlaces },
  };
}

type RowLike = {
  role: "PICKUP" | "DROPOFF";
  kind: string;
  lat: number | null;
  lng: number | null;
  label: string | null;
  radiusM: number | null;
  isPrimary: boolean;
  place: { code: string } | null;
};

function setRadius(state: LocationsFormState, radiusM: number | null) {
  const r = radiusFromDb(radiusM);
  state.radius = r;
  // A distance that is not one of the presets was typed by the student.
  state.customText =
    r !== "ANY" && !RADIUS_CHOICES.includes(r)
      ? r < 1000
        ? `${r} m`
        : `${Number((r / 1000).toFixed(2))} km`
      : null;
}

/** Saved rows back to form state, for editing. */
export function locationsStateFromRows(
  direction: Direction,
  rows: RowLike[],
): LocationsFormState {
  const state = emptyLocationsState();
  state.anywhere = false;
  const roles = locationRoles(direction);
  let regionRadius: number | null | undefined;
  let anchorRadius: number | null | undefined;

  for (const r of rows) {
    if (r.role === roles.home) {
      if (r.isPrimary) {
        state.anchorKind = r.kind as AnchorKind;
        state.sectorCode = r.place?.code ?? "";
        state.pin = r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng } : null;
        state.label = r.label ?? "";
        anchorRadius = r.radiusM;
      } else if (r.place) {
        state.regions.push(r.place.code);
        regionRadius ??= r.radiusM;
      }
    } else if (r.kind === "NUST_GENERAL") {
      state.anywhere = true;
    } else if (r.place) {
      state.campusPlaces.push(r.place.code);
    }
  }
  // Extra sectors with a distance mean "the area around them"; 0 means only the sector itself.
  if (regionRadius !== undefined && regionRadius !== 0) state.regionMode = "RADIUS";
  if (anchorRadius !== undefined) setRadius(state, anchorRadius);
  else if (state.regionMode === "RADIUS") setRadius(state, regionRadius ?? null);
  if (rows.length === 0) state.anywhere = true;
  return state;
}
