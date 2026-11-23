import { QUICK_PLACES } from "@/lib/quick-places";
import { nearestPlace } from "@/lib/geo";
import { describeSchedule, type Day, type Direction } from "@/lib/trips/schedule";
import type { MatchRow } from "./adapter";
import type { PairMatch, Strength } from "./pair";
import type { ExplainLine } from "./score";
import { TUNING } from "./tuning";

/**
 * The ANONYMOUS card: the only thing about another student that a match feed ever contains before
 * both sides have accepted. It is built field by field from an explicit list, never by copying a row,
 * so private data cannot slip in by accident. The test suite checks the exact set of fields and scans
 * the output for names, emails, coordinates and fares.
 *
 * Deliberately NOT here: name, email, phone, student id, exact home or pickup point, custom place
 * names, fare values, flexibility settings.
 */
export type AnonymousCard = {
  /** The other student's trip, used to request a match. It reveals nothing about who they are. */
  tripId: string;
  role: "OFFER" | "FIND";
  department: { code: string; name: string };
  batch: number;
  degreeLevel: "BACHELORS" | "MASTERS";
  tripType: "REGULAR" | "ONE_TIME";
  direction: Direction;
  event: { name: string; date: string } | null;
  /** Times rounded to the nearest 5 minutes ("around"), grouped by day. */
  schedule: string[];
  /** General, sector-level areas only. */
  areas: { home: string; campus: string };
  vehicle: {
    type: "CAR" | "MOTORBIKE" | null;
    preference: "CAR" | "MOTORBIKE" | "EITHER" | null;
    seatsAvailable: number | null;
  };
  score: number;
  strength: Strength;
  compatibleDays: Day[];
  /** The pair covers less than half of what the seeker wants: shown, but never under "Suggested". */
  partial: boolean;
  /** The other trip appeared or changed since the student last looked at Matches. */
  isNew: boolean;
  summary: string[];
  explanation: ExplainLine[];
  /** Where a request between the two stands, if one exists (Part 10). */
  status: string | null;
};

/** Exactly the fields a card may have. A test compares this list with what the builder produces. */
export const CARD_FIELDS = [
  "tripId",
  "role",
  "department",
  "batch",
  "degreeLevel",
  "tripType",
  "direction",
  "event",
  "schedule",
  "areas",
  "vehicle",
  "score",
  "strength",
  "compatibleDays",
  "partial",
  "isNew",
  "summary",
  "explanation",
  "status",
] as const;

type SectorPlace = { name: string; lat: number; lng: number };

/** Broad areas that can name a pin outside Islamabad's sectors (a pin in Saddar is "Near Saddar", not "Near G-10"). */
const AREA_REFERENCES: SectorPlace[] = QUICK_PLACES.filter(
  (p) => p.group === "RAWALPINDI" || p.group === "ISLAMABAD",
);

const round5 = (m: number | null) => (m === null ? null : Math.round(m / 5) * 5);

/** What a map pin is called on a public card: "Near" the closest sector or popular area, never the exact spot. */
export function describePin(
  point: { lat: number; lng: number },
  sectors: SectorPlace[],
): string {
  const near = nearestPlace(point, [...sectors, ...AREA_REFERENCES]);
  return near ? `Near ${near.place.name}` : "Islamabad area";
}

/** Home areas at sector level. A map pin or custom place becomes "Near <closest sector or popular area>". */
export function describeAreas(
  row: MatchRow,
  sectors: SectorPlace[],
): { home: string; campus: string } {
  const homeRole = row.direction === "FROM_NUST" ? "DROPOFF" : "PICKUP";
  const homeRows = row.locations.filter((l) => l.role === homeRole);
  const campusRows = row.locations.filter((l) => l.role !== homeRole);

  const names: string[] = [];
  const primary = homeRows.find((l) => l.isPrimary);
  const label = (l: (typeof homeRows)[number]): string | null => {
    if (l.kind === "SECTOR" && l.place) return l.place.name;
    if (l.lat !== null && l.lng !== null) {
      return describePin({ lat: l.lat, lng: l.lng }, sectors);
    }
    return null;
  };
  if (primary) {
    const t = label(primary);
    if (t) names.push(t);
  }
  for (const l of homeRows.filter((x) => !x.isPrimary)) {
    const t = label(l);
    if (t && !names.includes(t)) names.push(t);
  }

  const campus = campusRows.some((l) => l.kind === "NUST_GENERAL")
    ? "Anywhere at NUST"
    : campusRows.flatMap((l) => (l.place ? [l.place.name] : [])).join(", ");
  return { home: names.join(", "), campus };
}

export function buildCard(
  row: MatchRow,
  result: PairMatch,
  sectors: SectorPlace[],
  status: string | null = null,
): AnonymousCard {
  const rounded = row.schedule.map((s) => ({
    day: s.day,
    goingMinutes: round5(s.goingMinutes),
    leavingMinutes: round5(s.leavingMinutes),
  }));

  return {
    tripId: row.id,
    role: row.role,
    department: { code: row.student.departmentCode, name: row.student.department.name },
    batch: row.student.batch,
    degreeLevel: row.student.degreeLevel,
    tripType: row.tripType,
    direction: row.direction,
    event:
      row.tripType === "ONE_TIME" && row.eventName && row.eventDate
        ? { name: row.eventName, date: row.eventDate.toISOString().slice(0, 10) }
        : null,
    schedule: describeSchedule(rounded),
    areas: describeAreas(row, sectors),
    vehicle: {
      type: row.vehicleType,
      preference: row.vehiclePreference,
      seatsAvailable: row.role === "OFFER" ? row.seatsAvailable : null,
    },
    score: result.score,
    strength: overallStrength(result.score),
    compatibleDays: result.compatibleDays,
    partial: result.coverage < TUNING.suggestedMinCoverage,
    isNew: false,
    summary: result.summary,
    explanation: result.explanation,
    status,
  };
}

/** The label for the whole pair follows the overall score (the per-direction labels are in `summary`). */
export function overallStrength(score: number): Strength {
  return score >= 85 ? "STRONG" : score >= 70 ? "GOOD" : score >= 50 ? "FAIR" : "WEAK";
}

/** Splits a ranked list into the short "Suggested for you" list and the longer browsable rest. */
export function splitFeed(
  cards: AnonymousCard[],
  suggestedMin = 70,
  suggestedMax = 5,
  otherMax = 30,
) {
  // A partial match (covering under half of what the seeker wants) is listed, but never suggested.
  const suggested = cards
    .filter((c) => c.score >= suggestedMin && !c.partial)
    .slice(0, suggestedMax);
  const ids = new Set(suggested.map((c) => c.tripId));
  return {
    suggested,
    others: cards.filter((c) => !ids.has(c.tripId)).slice(0, otherMax),
  };
}
