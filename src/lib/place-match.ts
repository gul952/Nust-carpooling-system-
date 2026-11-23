import type { LatLng } from "@/lib/geo";
import { inServiceArea } from "@/lib/geo";

/**
 * "Type anything, get the closest listed place". Used wherever a student picks from our own lists
 * (sectors, places at NUST) so that what they type always ends up as one of the same options the
 * rest of the site uses, never free text. Matching ignores case, spaces and punctuation, so
 * "g13/1", "G 13 1" and "G-13/1" are all the same sector, and a small typo still finds its place.
 */

/** Lower case with only letters and digits: "G-13/1" becomes "g131". */
export const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Edit distance between two short strings (insert, delete, replace). */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Lower is better; null when the place is not a plausible answer to the query. */
function rank(name: string, query: string): number | null {
  const n = squash(name);
  const q = squash(query);
  if (!q) return null;
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  // A word of the name starts with the query ("hostel" finds "Attar Hostels").
  const words = name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (words.some((w) => w.startsWith(q))) return 2;
  if (n.includes(q)) return 3;
  // Typos: compare with the same-length start of the name, and with each word. Never for anything
  // with a digit in it: G-13 and G-10 are different sectors, not a misspelling of each other.
  if (q.length >= 3 && !/\d/.test(q)) {
    const allowed = q.length >= 7 ? 2 : 1;
    const best = Math.min(
      editDistance(n.slice(0, q.length), q),
      ...words.map((w) => editDistance(w.slice(0, q.length), q)),
    );
    if (best <= allowed) return 4 + best;
  }
  return null;
}

/** The listed places closest to what was typed, best first. Empty when nothing is close. */
export function closestPlaces<T extends { name: string }>(
  items: readonly T[],
  query: string,
  limit = 6,
): T[] {
  const scored: { item: T; r: number }[] = [];
  for (const item of items) {
    const r = rank(item.name, query);
    if (r !== null) scored.push({ item, r });
  }
  scored.sort(
    (a, b) =>
      a.r - b.r || a.item.name.localeCompare(b.item.name, undefined, { numeric: true }),
  );
  return scored.slice(0, limit).map((s) => s.item);
}

/**
 * Reads "33.6425, 72.9930" (or with spaces, a semicolon, or N/E marks) as a point.
 * Returns null when the text is not coordinates; `outside` is true when they are valid numbers but
 * not in the Islamabad / Rawalpindi area. Latitude first, but swapped values are accepted when
 * only the swapped order falls in the area (people copy them either way round).
 */
export function parseCoordinates(
  text: string,
): { point: LatLng; outside: false } | { point: null; outside: true } | null {
  const m = text
    .trim()
    .replace(/[°NnEe]/g, " ")
    .match(/^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (inServiceArea({ lat: a, lng: b }))
    return { point: { lat: a, lng: b }, outside: false };
  if (inServiceArea({ lat: b, lng: a }))
    return { point: { lat: b, lng: a }, outside: false };
  return { point: null, outside: true };
}
