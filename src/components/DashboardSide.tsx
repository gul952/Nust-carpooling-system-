import Link from "next/link";
import { MatchCard } from "@/components/MatchCard";
import { RequestButton } from "@/components/RequestButton";
import { Card, Chip, EmptyState, buttonClass } from "@/components/ui";
import type { SideSummary } from "@/lib/dashboard/summary";
import type { MatchItem } from "@/lib/matching/reveal";

const TITLE = {
  single: { PROVIDER: "My ride offers", SEEKER: "My ride requirements" },
  either: { PROVIDER: "As a ride provider", SEEKER: "As a ride seeker" },
} as const;
const NEW_TRIP = { PROVIDER: "Offer a ride", SEEKER: "Find a ride" } as const;
const STATUS = {
  ACTIVE: { label: "Active", tone: "success" },
  INACTIVE: { label: "Paused", tone: "neutral" },
  DRAFT: { label: "Draft", tone: "warning" },
} as const;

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
      className={`border-border bg-surface hover:bg-tint focus-visible:outline-brand rounded-md border border-t-4 p-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${highlight ? "border-t-accent" : "border-t-brand"}`}
    >
      <p className="text-brand font-serif text-3xl leading-none font-bold">{value}</p>
      <p className="text-muted mt-1.5 text-xs font-medium">{label}</p>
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
        className="bg-brand border-accent grid size-10 shrink-0 place-items-center rounded-full border-2 font-serif font-bold text-white"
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

/** One side (provider or seeker) of the student dashboard. Everything here belongs to the signed-in student. */
export function DashboardSide({
  summary,
  either,
}: {
  summary: SideSummary;
  either: boolean;
}) {
  const s = summary;
  const title = TITLE[either ? "either" : "single"][s.side];
  const live = s.trips.filter((t) => t.status !== "DRAFT");
  return (
    <section aria-labelledby={`side-${s.side}`} className="mt-10">
      <h2
        id={`side-${s.side}`}
        className="border-border border-b pb-2 text-2xl font-semibold"
      >
        {title}
      </h2>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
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

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-semibold">
                {s.side === "PROVIDER" ? "My ride" : "My requirements"}
              </h3>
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
                    className="border-border bg-background/50 flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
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
              <h3 className="text-lg font-semibold">Accepted by both, not finished</h3>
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
              <h3 className="text-lg font-semibold">Confirmed carpools</h3>
              <ul className="mt-2 flex flex-col gap-2">
                {s.confirmed.map((i) => (
                  <PersonLine key={i.id} item={i} />
                ))}
              </ul>
            </div>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold">Suggested for you</h3>
            {s.suggestedTotal > 0 && (
              <Link href="/matches" className={textLink}>
                See all matches
              </Link>
            )}
          </div>
          {s.suggested.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-4">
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
