import { SERVICE_AREA, inServiceArea } from "@/lib/geo";
import type { QuickPlace } from "@/lib/quick-places";

/**
 * Finding a place by name, for the "pin on the map" step. Two sources, both free:
 * our own list of Islamabad sectors and NUST places (instant, offline), and OpenStreetMap's
 * public search (Nominatim) for anywhere else, such as a street in Rawalpindi.
 *
 * Nominatim's usage rules are respected: one search per press of the button (never as you type),
 * results limited and kept inside our service area. The search text goes from the student's own
 * browser to OpenStreetMap; nothing is stored by us.
 */
export type FoundPlace = {
  id: string;
  name: string;
  /** A short line saying where it is, for telling similar names apart. */
  detail: string;
  lat: number;
  lng: number;
  source: "LIST" | "MAP" | "COORDS";
};

export type ListedPlace = {
  code: string;
  kind: string;
  name: string;
  lat: number;
  lng: number;
};

export const MIN_QUERY_LENGTH = 3;
const MAX_QUERY_LENGTH = 80;
export const MAX_RESULTS = 8;

/** Trims and tidies a query; null when it is too short or too long to search. */
export function cleanQuery(raw: string): string | null {
  const q = raw.replace(/\s+/g, " ").trim();
  return q.length >= MIN_QUERY_LENGTH && q.length <= MAX_QUERY_LENGTH ? q : null;
}

const KIND_LABEL: Record<string, string> = {
  SECTOR: "Islamabad sector",
  NUST_GATE: "NUST gate",
  NUST_DEPARTMENT: "NUST school or department",
  NUST_LANDMARK: "NUST",
  RAWALPINDI: "Rawalpindi area",
  ISLAMABAD: "Islamabad area or housing society",
  STATION: "Station",
  HOSTEL: "Private hostel near NUST",
};

/** The popular places, shaped like our other listed places so one search covers them all. */
export const quickAsListed = (quick: readonly QuickPlace[]): ListedPlace[] =>
  quick.map((q) => ({ code: q.id, kind: q.group, name: q.name, lat: q.lat, lng: q.lng }));

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9/ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Our own places whose name contains every word typed, best matches (starting with the query) first. */
export function searchListed(
  places: readonly ListedPlace[],
  query: string,
  limit = 6,
): FoundPlace[] {
  const q = cleanQuery(query);
  if (!q) return [];
  const words = norm(q).split(" ").filter(Boolean);
  const scored: { p: ListedPlace; rank: number }[] = [];
  for (const p of places) {
    const n = norm(p.name);
    if (!words.every((w) => n.includes(w))) continue;
    const rank = n.startsWith(words[0])
      ? 0
      : n.split(" ").some((t) => t.startsWith(words[0]))
        ? 1
        : 2;
    scored.push({ p, rank });
  }
  scored.sort(
    (a, b) =>
      a.rank - b.rank || a.p.name.localeCompare(b.p.name, undefined, { numeric: true }),
  );
  return scored.slice(0, limit).map(({ p }) => ({
    id: `list:${p.code}`,
    name: p.name,
    detail: KIND_LABEL[p.kind] ?? "NUST",
    lat: p.lat,
    lng: p.lng,
    source: "LIST" as const,
  }));
}

/** The OpenStreetMap search address for a tidy query, biased towards Islamabad and Rawalpindi. */
export function nominatimUrl(query: string): string {
  const q = cleanQuery(query);
  if (!q) throw new Error("Search text is too short.");
  const params = new URLSearchParams({
    format: "jsonv2",
    q,
    limit: "10",
    countrycodes: "pk",
    "accept-language": "en",
    addressdetails: "1",
    // west, north, east, south: prefer results in our area, without hiding others
    viewbox: `${SERVICE_AREA.minLng},${SERVICE_AREA.maxLat},${SERVICE_AREA.maxLng},${SERVICE_AREA.minLat}`,
    bounded: "0",
  });
  return `https://nominatim.openstreetmap.org/search?${params.toString()}`;
}

type RawResult = {
  place_id?: number | string;
  osm_id?: number | string;
  osm_type?: string;
  lat?: string | number;
  lon?: string | number;
  name?: string;
  display_name?: string;
  addresstype?: string;
  type?: string;
  address?: Record<string, string>;
};

/** Reads an OpenStreetMap search answer defensively: bad rows are skipped, results stay in our area. */
export function parseNominatim(json: unknown, limit = MAX_RESULTS): FoundPlace[] {
  if (!Array.isArray(json)) return [];
  const seen = new Set<string>();
  const out: FoundPlace[] = [];
  for (const raw of json as RawResult[]) {
    if (!raw || typeof raw !== "object") continue;
    const lat = Number(raw.lat);
    const lng = Number(raw.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inServiceArea({ lat, lng }))
      continue;
    const display = typeof raw.display_name === "string" ? raw.display_name : "";
    const parts = display
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const name = (typeof raw.name === "string" && raw.name.trim()) || parts[0] || "";
    if (!name) continue;
    const a = raw.address ?? {};
    const detail =
      [
        a.suburb ?? a.neighbourhood ?? a.quarter,
        a.city ?? a.town ?? a.village ?? a.state_district,
      ]
        .filter(Boolean)
        .join(", ") || parts.slice(1, 3).join(", ");
    const key = `${name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `map:${raw.osm_type ?? "x"}${raw.osm_id ?? raw.place_id ?? out.length}`,
      name: name.slice(0, 120),
      detail: detail.slice(0, 120),
      lat,
      lng,
      source: "MAP",
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** One online search. Never throws: a failure becomes a short message the form can show. */
export async function searchOnline(
  query: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<{ results: FoundPlace[]; error: string | null }> {
  if (!cleanQuery(query))
    return { results: [], error: `Type at least ${MIN_QUERY_LENGTH} letters to search.` };
  try {
    const res = await fetchImpl(nominatimUrl(query), {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok)
      return {
        results: [],
        error:
          res.status === 429
            ? "Too many searches just now. Wait a few seconds and try again."
            : "The map search is not available right now. You can still tap the map.",
      };
    return { results: parseNominatim(await res.json()), error: null };
  } catch (e) {
    if ((e as { name?: string }).name === "AbortError")
      return { results: [], error: null };
    return {
      results: [],
      error:
        "We could not reach the map search. Check your connection, or tap the map instead.",
    };
  }
}
