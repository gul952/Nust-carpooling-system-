export type LatLng = { lat: number; lng: number };

/**
 * Islamabad / Rawalpindi metropolitan area, with margin (Taxila, Bahria Town, Chak Shahzad).
 * Pins outside it are rejected: this is a campus carpool, not a nationwide service.
 */
export const SERVICE_AREA = {
  minLat: 33.35,
  maxLat: 33.95,
  minLng: 72.6,
  maxLng: 73.4,
} as const;

export function inServiceArea(p: LatLng): boolean {
  return (
    p.lat >= SERVICE_AREA.minLat &&
    p.lat <= SERVICE_AREA.maxLat &&
    p.lng >= SERVICE_AREA.minLng &&
    p.lng <= SERVICE_AREA.maxLng
  );
}

const EARTH_RADIUS_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle (haversine) distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The closest of `places` to `point`, or null when there are none. */
export function nearestPlace<T extends LatLng>(
  point: LatLng,
  places: readonly T[],
): { place: T; km: number } | null {
  let best: { place: T; km: number } | null = null;
  for (const place of places) {
    const km = distanceKm(point, place);
    if (!best || km < best.km) best = { place, km };
  }
  return best;
}
