import { DIRECTION_LABEL, describeSchedule, type Direction } from "./schedule";

type Numbered = { id: string; createdAt: Date };

/**
 * "Trip 1", "Trip 2"…: the student's trips counted oldest first, so a trip keeps its number when
 * newer trips are added and two similar trips can always be told apart. Count over ALL the
 * student's trips (not just the ones on screen) so a number means the same thing on every page.
 */
export function tripNumbers(trips: readonly Numbered[]): Map<string, number> {
  const oldestFirst = [...trips].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
  );
  return new Map(oldestFirst.map((t, i) => [t.id, i + 1]));
}

type Labelled = {
  tripType: string;
  eventName: string | null;
  direction: Direction;
  schedule: Parameters<typeof describeSchedule>[0];
};

/** "Trip 2 · Regular commute · Mon, Wed · from NUST 4:30 PM": enough to recognise a trip at a glance. */
export function tripLabel(trip: Labelled, number: number | undefined): string {
  const what =
    trip.tripType === "ONE_TIME" ? (trip.eventName ?? "Event") : "Regular commute";
  const when = describeSchedule(trip.schedule)[0] ?? DIRECTION_LABEL[trip.direction];
  return [number ? `Trip ${number}` : null, what, when].filter(Boolean).join(" · ");
}
