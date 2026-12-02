import type { Mode } from "./labels";

export type TripRole = "OFFER" | "FIND";

/**
 * Whether a student's chosen mode lets trips on this side take part: matched, shown on the
 * dashboard and listed under My trips. A student who has not chosen yet has no trips, so no
 * restriction applies to them.
 */
export function modeAllows(mode: Mode | null | undefined, role: TripRole): boolean {
  return !mode || mode === "EITHER" || mode === role;
}

/** The sides a mode closes: Offering closes finding, Finding closes offering, Either closes none. */
export function closedRoles(mode: Mode | null | undefined): TripRole[] {
  return (["OFFER", "FIND"] as const).filter((role) => !modeAllows(mode, role));
}
