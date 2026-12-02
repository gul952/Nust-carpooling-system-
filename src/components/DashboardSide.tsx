import Link from "next/link";
import { MatchCard } from "@/components/MatchCard";
import { RequestButton } from "@/components/RequestButton";
import { Card, Chip, EmptyState, buttonClass } from "@/components/ui";
import type { SideSummary } from "@/lib/dashboard/summary";
import type { MatchItem } from "@/lib/matching/reveal";

const TITLE = { PROVIDER: "My ride offers", SEEKER: "My ride requirements" } as const;
const NEW_TRIP = { PROVIDER: "Offer a ride", SEEKER: "Find a ride" } as const;
const STATUS = {
  ACTIVE: { label: "Active", tone: "success" },
  INACTIVE: { label: "Paused", tone: "neutral" },
  DRAFT: { label: "Draft", tone: "warning" },
} as const;
/** How many confirmed carpools the dashboard lists before pointing to Requests. */
const CONFIRMED_SHOWN = 3;

const textLink =
  "text-brand text-sm font-semibold underline underline-offset-2 hover:text-night";

function Stat({
  label,
  value,
  href,
  highlight,
}: {
  label: string;
  value: number;
  href: string;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`border-border bg-surface hover:bg-tint focus-visible:outline-brand flex items-baseline gap-2.5 rounded-md border border-l-4 px-3.5 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${highlight ? "border-l-accent" : "border-l-brand"}`}
    >
      <span className="text-brand font-serif text-2xl leading-none font-bold">
        {value}
      </span>
      <span className="text-muted text-xs leading-tight font-medium">{label}</span>
    </Link>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function PersonLine({ item }: { item: MatchItem }) {
  if (!item.other.revealed) return null;
  const p = item.other.profile;
  return (
    <li className="border-border bg-surface flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
      <span
        aria-hidden
        className="bg-brand border-accent grid size-9 shrink-0 place-items-center rounded-full border-2 font-serif text-sm font-bold text-white"
      >
        {initials(p.name)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{p.name}</span>
        <span className="text-muted block">
          {p.department} · Batch {p.batch}
        </span>
      </span>
      <a
        className="text-brand font-semibold break-all underline"
        href={`mailto:${p.email}?subject=NUST%20Carpool`}
      >
        {p.email}
      </a>
    </li>
  );
}

/**
 * One side (provider or seeker) of the student dashboard: a row of numbers, then "My trips" next to
 * the best few suggestions. Everything here belongs to the signed-in student. When a student uses
 * both sides the page shows one side at a time (tabs), so this component never needs a heading then.
 */
export function DashboardSide({
  summary,
  heading,
}: {
  summary: SideSummary;
  /** Show the side's own heading (a student who only uses one side). */
  heading: boolean;
}) {
  const s = summary;
  const live = s.trips.filter((t) => t.status !== "DRAFT");
  // Headings follow the level above them: under the side's own h2 they are h3, and when the side
  // sits in a tab (so it has no heading of its own) they are h2, so no level is skipped.
  const Sub = heading ? "h3" : "h2";
  return (
    <section aria-label={TITLE[s.side]}>
      {heading && (
        <h2 className="border-border mb-4 border-b pb-2 text-2xl font-semibold">
          {TITLE[s.side]}
        </h2>
      )}

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Stat label="Active trips" value={s.activeTrips} href="/trips" />
        <Stat label="Suggested matches" value={s.suggestedTotal} href="/matches" />
        <Stat
          label="Waiting for your reply"
          value={s.needsReply}
          href="/requests"
          highlight={s.needsReply > 0}
        />
        <Stat label="Confirmed carpools" value={s.confirmed.length} href="/requests" />
      </div>

      {s.waiting > 0 && (
        <p className="text-muted mt-3 text-sm">
          You sent {s.waiting} request{s.waiting === 1 ? "" : "s"} still waiting for an
          answer.{" "}
          <Link href="/requests" className={textLink}>
            View
          </Link>
        </p>
      )}

      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="flex flex-col gap-5">
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Sub className="text-lg font-semibold">
                {s.side === "PROVIDER" ? "My ride" : "My requirements"}
              </Sub>
              <Link href="/trips" className={textLink}>
                Manage trips
              </Link>
            </div>
            {s.trips.length === 0 ? (
              <div className="mt-3">
                <p className="text-muted text-sm">
                  {s.side === "PROVIDER"
                    ? "You haven't offered a ride yet."
                    : "You haven't said what ride you need yet."}
                </p>
                <Link href="/trips/new" className={buttonClass("primary", "mt-3")}>
                  {NEW_TRIP[s.side]}
                </Link>
              </div>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {s.trips.map((t) => (
                  <li
                    key={t.id}
                    className="border-border bg-background/50 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold">{t.title}</span>
                      <span className="text-muted block">
                        {t.schedule[0] ?? "No schedule yet"}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      {t.full && <Chip tone="warning">Full</Chip>}
                      {t.ended && <Chip>Event passed</Chip>}
                      <Chip tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Chip>
                      {t.status === "DRAFT" && (
                        <Link href="/trips" className={textLink}>
                          Finish setup
                        </Link>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {s.matched.length > 0 && (
            <div>
              <Sub className="text-lg font-semibold">Accepted by both, not finished</Sub>
              <p className="text-muted text-sm">
                Open Requests and press Confirm carpool to finish.
              </p>
              <ul className="mt-2 flex flex-col gap-2">
                {s.matched.map((i) => (
                  <PersonLine key={i.id} item={i} />
                ))}
              </ul>
            </div>
          )}

          {s.confirmed.length > 0 && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Sub className="text-lg font-semibold">Confirmed carpools</Sub>
                {s.confirmed.length > CONFIRMED_SHOWN && (
                  <Link href="/requests" className={textLink}>
                    View all {s.confirmed.length}
                  </Link>
                )}
              </div>
              <ul className="mt-2 flex flex-col gap-2">
                {s.confirmed.slice(0, CONFIRMED_SHOWN).map((i) => (
                  <PersonLine key={i.id} item={i} />
                ))}
              </ul>
            </div>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Sub className="text-lg font-semibold">Suggested for you</Sub>
            {s.suggestedTotal > 0 && (
              <Link href="/matches" className={textLink}>
                See all {s.suggestedTotal} match{s.suggestedTotal === 1 ? "" : "es"}
              </Link>
            )}
          </div>
          {s.suggested.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-3">
              {s.suggested.map(({ card, myTripId }) => (
                <li key={card.tripId}>
                  <MatchCard
                    card={card}
                    footer={
                      <RequestButton
                        myTripId={myTripId}
                        otherTripId={card.tripId}
                        status={card.status}
                      />
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-3">
              <EmptyState title="No suggestions yet">
                {s.activeTrips === 0
                  ? live.length > 0 || s.draftTrips > 0
                    ? "Activate a trip to see matches."
                    : "Create a trip to see matches."
                  : "No matches yet. New students are checked against your trip every time you open this page."}
              </EmptyState>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
