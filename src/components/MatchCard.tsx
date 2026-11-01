import type { AnonymousCard } from "@/lib/matching/cards";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";

const DEGREE = { BACHELORS: "Bachelor's", MASTERS: "Master's" } as const;
const PREF = {
  CAR: "a car",
  MOTORBIKE: "a motorbike",
  EITHER: "either a car or a motorbike",
} as const;
const STRENGTH_STYLE = {
  STRONG: "border-success text-success",
  GOOD: "border-brand text-brand",
  FAIR: "border-accent text-foreground",
  WEAK: "border-border text-muted",
  NONE: "border-border text-muted",
} as const;
const STATUS_TEXT: Record<string, string> = {
  REQUEST_SENT: "Request sent",
  PENDING: "Waiting for a reply",
  MUTUALLY_ACCEPTED: "Both accepted",
  CONFIRMED: "Confirmed",
};

/**
 * An ANONYMOUS match card. It only ever renders what `buildCard` provides: the other student is
 * "NUST student" until both sides accept a match, then the full profile is revealed (Part 10).
 */
export function MatchCard({ card }: { card: AnonymousCard }) {
  const providing = card.role === "OFFER";
  return (
    <article
      aria-label={`Potential match, ${card.score} percent compatible`}
      className="border-border bg-surface rounded-md border p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">NUST student</h3>
          <p className="text-muted text-sm">
            {card.department.code} · Batch {card.batch} · {DEGREE[card.degreeLevel]}
          </p>
        </div>
        <p
          className={`rounded-full border px-3 py-1 text-sm font-semibold ${STRENGTH_STYLE[card.strength]}`}
        >
          {card.score}% compatible
        </p>
      </header>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
        <dt className="text-muted">Trip</dt>
        <dd>
          {providing ? "Offering a ride" : "Looking for a ride"} ·{" "}
          {card.event ? `${card.event.name} (${card.event.date})` : "Regular commute"} ·{" "}
          {DIRECTION_LABEL[card.direction]}
        </dd>

        <dt className="text-muted">Around</dt>
        <dd>
          <ul className="flex flex-col gap-0.5">
            {card.schedule.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </dd>

        <dt className="text-muted">Area</dt>
        <dd>
          {card.areas.home} → {card.areas.campus}
        </dd>

        <dt className="text-muted">Vehicle</dt>
        <dd>
          {providing
            ? `${card.vehicle.type === "MOTORBIKE" ? "Motorbike" : "Car"} · ${card.vehicle.seatsAvailable} seat${card.vehicle.seatsAvailable === 1 ? "" : "s"} available`
            : `Prefers ${card.vehicle.preference ? PREF[card.vehicle.preference] : "any vehicle"}`}
        </dd>
      </dl>

      {card.summary.length > 0 && (
        <ul className="mt-4 flex flex-col gap-0.5 text-sm font-medium">
          {card.summary.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}

      <ul className="mt-3 flex flex-col gap-1 text-sm">
        {card.explanation.map((l) => (
          <li key={l.text} className="flex gap-2">
            <span aria-hidden className={l.ok ? "text-success" : "text-danger"}>
              {l.ok ? "✓" : "!"}
            </span>
            <span className="sr-only">{l.ok ? "Good: " : "Note: "}</span>
            <span className={l.ok ? "" : "text-muted"}>{l.text}</span>
          </li>
        ))}
      </ul>

      <footer className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled
          className="bg-brand text-brand-foreground inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold opacity-50"
        >
          Request match
        </button>
        <p className="text-muted text-xs">
          {card.status
            ? (STATUS_TEXT[card.status] ?? card.status)
            : "Requests open in the next update. Your name and email stay hidden until you both accept."}
        </p>
      </footer>
    </article>
  );
}
