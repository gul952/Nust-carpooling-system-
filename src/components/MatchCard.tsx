import { CheckIcon, Chip } from "@/components/ui";
import type { AnonymousCard } from "@/lib/matching/cards";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";

const DEGREE = { BACHELORS: "Bachelor's", MASTERS: "Master's" } as const;
const PREF = {
  CAR: "a car",
  MOTORBIKE: "a motorbike",
  EITHER: "either a car or a motorbike",
} as const;
const STRENGTH = {
  STRONG: { label: "Strong match", style: "text-success" },
  GOOD: { label: "Good match", style: "text-brand" },
  FAIR: { label: "Fair match", style: "text-accent-text" },
  WEAK: { label: "Weak match", style: "text-muted" },
  NONE: { label: "Not compatible", style: "text-muted" },
} as const;

/**
 * An ANONYMOUS match card. It only ever renders what `buildCard` provides: the other student is
 * "NUST student" until both sides accept a match, then the full profile is revealed (Part 10).
 */
export function MatchCard({
  card,
  footer,
}: {
  card: AnonymousCard;
  footer?: React.ReactNode;
}) {
  const providing = card.role === "OFFER";
  const strength = STRENGTH[card.strength];
  return (
    <article
      aria-label={`Potential match, ${card.score} percent compatible`}
      className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-5"
    >
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-semibold">NUST student</h3>
            <Chip tone="info">Anonymous</Chip>
          </div>
          <p className="text-muted mt-0.5 text-sm">
            {card.department.name} · Batch {card.batch} · {DEGREE[card.degreeLevel]}
          </p>
        </div>
        <p className="sm:border-border flex shrink-0 items-baseline gap-2 sm:min-w-28 sm:flex-col sm:items-center sm:gap-0 sm:border-l sm:border-dashed sm:pl-6">
          <span className="text-brand font-serif text-4xl leading-none font-bold">
            {card.score}
            <span className="text-xl">%</span>
          </span>
          <span
            className={`text-xs font-semibold tracking-wide uppercase sm:mt-1 ${strength.style}`}
          >
            {strength.label}
            <span className="sr-only">, {card.score} percent compatible</span>
          </span>
        </p>
      </header>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[7rem_1fr]">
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
        <ul className="bg-background mt-4 flex flex-col gap-0.5 rounded-sm px-3 py-2 text-sm font-medium">
          {card.summary.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}

      <ul className="mt-3 flex flex-col gap-1 text-sm">
        {card.explanation.map((l) => (
          <li key={l.text} className="flex gap-2">
            {l.ok ? (
              <CheckIcon className="text-success mt-1" />
            ) : (
              <span
                aria-hidden
                className="text-danger mt-px w-3.5 shrink-0 text-center font-bold"
              >
                !
              </span>
            )}
            <span className="sr-only">{l.ok ? "Good: " : "Note: "}</span>
            <span className={l.ok ? "" : "text-muted"}>{l.text}</span>
          </li>
        ))}
      </ul>

      {footer && (
        <footer className="border-border mt-4 flex flex-wrap items-center gap-3 border-t pt-4">
          {footer}
        </footer>
      )}
    </article>
  );
}
