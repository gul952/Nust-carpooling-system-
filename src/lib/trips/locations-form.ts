import {
  radiusFromDb,
  locationRoles,
  type LocationsInput,
  type Radius,
} from "./locations";
import type { Direction } from "./schedule";

export type AnchorKind = "SECTOR" | "MAP_POINT" | "CUSTOM";

export type LocationsFormState = {
  anchorKind: AnchorKind;
  sectorCode: string;
  pin: { lat: number; lng: number } | null;
  label: string;
  radius: Radius;
  regions: string[];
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
    regions: [],
    anywhere: true,
    campusPlaces: [],
  };
}

/** Form state to the API payload. An unfilled anchor is simply omitted (sectors-only trips). */
export function stateToLocationsPayload(s: LocationsFormState): LocationsInput {
  let anchor: NonNullable<LocationsInput["home"]["anchor"]> | undefined;
  if (s.anchorKind === "SECTOR" && s.sectorCode)
    anchor = { kind: "SECTOR", placeCode: s.sectorCode };
  else if (s.anchorKind === "MAP_POINT" && s.pin) {
    anchor = {
      kind: "MAP_POINT",
      lat: s.pin.lat,
      lng: s.pin.lng,
      ...(s.label.trim() ? { label: s.label.trim() } : {}),
    };
  } else if (s.anchorKind === "CUSTOM" && s.pin) {
    anchor = { kind: "CUSTOM", lat: s.pin.lat, lng: s.pin.lng, label: s.label.trim() };
  }
  return {
    home: { ...(anchor ? { anchor } : {}), radius: s.radius, regions: s.regions },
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

/** Saved rows back to form state, for editing. */
export function locationsStateFromRows(
  direction: Direction,
  rows: RowLike[],
): LocationsFormState {
  const state = emptyLocationsState();
  state.anywhere = false;
  const roles = locationRoles(direction);
  for (const r of rows) {
    if (r.role === roles.home) {
      if (r.isPrimary) {
        state.anchorKind = r.kind as AnchorKind;
        state.sectorCode = r.place?.code ?? "";
        state.pin = r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng } : null;
        state.label = r.label ?? "";
        state.radius = radiusFromDb(r.radiusM);
      } else if (r.place) {
        state.regions.push(r.place.code);
      }
    } else if (r.kind === "NUST_GENERAL") {
      state.anywhere = true;
    } else if (r.place) {
      state.campusPlaces.push(r.place.code);
    }
  }
  if (rows.length === 0) state.anywhere = true;
  return state;
}
