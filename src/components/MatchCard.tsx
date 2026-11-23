import { CheckIcon, Chip, Disclosure } from "@/components/ui";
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
 * "NUST student" until both sides accept a match, then the full profile is revealed.
 *
 * The card shows the few things that decide whether to ask (who, when, where, the score) and keeps
 * the full reasoning one click away under "Why this match".
 */
export function MatchCard({
  card,
  footer,
  notice,
  as: Title = "h3",
}: {
  card: AnonymousCard;
  /** The card's heading level: h3 under a page's own h2 (the default), h2 on a page that has none. */
  as?: "h2" | "h3";
  footer?: React.ReactNode;
  /** A line above the buttons, e.g. why a request cannot be accepted right now. */
  notice?: React.ReactNode;
}) {
  const providing = card.role === "OFFER";
  const strength = STRENGTH[card.strength];
  const vehicle = providing
    ? `${card.vehicle.type === "MOTORBIKE" ? "Motorbike" : "Car"} · ${card.vehicle.seatsAvailable} seat${card.vehicle.seatsAvailable === 1 ? "" : "s"} available`
    : `Prefers ${card.vehicle.preference ? PREF[card.vehicle.preference] : "any vehicle"}`;
  return (
    <article
      aria-label={`Potential match, ${card.score} percent compatible`}
      className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-4 sm:p-5"
    >
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Title className="text-lg font-semibold">NUST student</Title>
            {card.isNew && <Chip tone="success">New</Chip>}
            <Chip tone="info">Anonymous</Chip>
            <Chip tone="neutral">
              {providing ? "Offering a ride" : "Looking for a ride"}
            </Chip>
          </div>
          <p className="text-muted mt-0.5 text-sm">
            {card.department.name} · Batch {card.batch} · {DEGREE[card.degreeLevel]}
          </p>
        </div>
        <p className="border-border flex shrink-0 flex-col items-center border-l border-dashed pl-4 sm:pl-6">
          <span className="text-brand font-serif text-3xl leading-none font-bold">
            {card.score}
            <span className="text-lg">%</span>
          </span>
          <span
            className={`mt-1 text-[11px] font-semibold tracking-wide uppercase ${strength.style}`}
          >
            {strength.label}
            <span className="sr-only">, {card.score} percent compatible</span>
          </span>
        </p>
      </header>

      <dl className="mt-3 grid gap-x-5 gap-y-1.5 text-sm sm:grid-cols-[5.5rem_1fr]">
        <dt className="text-muted">Trip</dt>
        <dd>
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

        {card.partial && (
          <>
            <dt className="text-muted">Covers</dt>
            <dd className="text-warning font-medium">Only part of the trips you need</dd>
          </>
        )}

        <dt className="text-muted">Area</dt>
        <dd>
          {card.areas.home} → {card.areas.campus}
        </dd>
      </dl>

      <Disclosure summary="Why this match" hint={vehicle} className="mt-2">
        {card.summary.length > 0 && (
          <ul className="bg-background flex flex-col gap-0.5 rounded-sm px-3 py-2 text-sm font-medium">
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
      </Disclosure>

      {notice && <div className="mt-3">{notice}</div>}
      {footer && (
        <footer className="border-border mt-3 flex flex-wrap items-center gap-3 border-t pt-3">
          {footer}
        </footer>
      )}
    </article>
  );
}
