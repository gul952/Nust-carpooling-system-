import Link from "next/link";
import { MatchCard } from "@/components/MatchCard";
import { RequestButton } from "@/components/RequestButton";
import type { SideSummary } from "@/lib/dashboard/summary";
import type { MatchItem } from "@/lib/matching/reveal";

const TITLE = {
  single: { PROVIDER: "My ride offers", SEEKER: "My ride requirements" },
  either: { PROVIDER: "As a ride provider", SEEKER: "As a ride seeker" },
} as const;
const NEW_TRIP = { PROVIDER: "Offer a ride", SEEKER: "Find a ride" } as const;
const STATUS = { ACTIVE: "Active", INACTIVE: "Paused", DRAFT: "Draft" } as const;

const linkBtn =
  "bg-brand text-brand-foreground inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold";
const textLink = "text-brand text-sm font-medium underline";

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
      className={`border-border bg-surface hover:border-brand rounded-md border p-3 ${highlight ? "border-accent" : ""}`}
    >
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-muted text-xs">{label}</p>
    </Link>
  );
}

function PersonLine({ item }: { item: MatchItem }) {
  if (!item.other.revealed) return null;
  const p = item.other.profile;
  return (
    <li className="border-border flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-md border p-3 text-sm">
      <span>
        <span className="font-semibold">{p.name}</span>{" "}
        <span className="text-muted">
          · {p.department} · Batch {p.batch}
        </span>
      </span>
      <a
        className="text-brand underline"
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
      <h2 id={`side-${s.side}`} className="text-xl font-semibold">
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

      <div className="border-border bg-surface mt-4 rounded-md border p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">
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
            <Link href="/trips/new" className={`${linkBtn} mt-3`}>
              {NEW_TRIP[s.side]}
            </Link>
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {s.trips.map((t) => (
              <li
                key={t.id}
                className="border-border flex flex-wrap items-baseline justify-between gap-2 rounded-md border p-3 text-sm"
              >
                <span>
                  <span className="font-medium">{t.title}</span>
                  <span className="text-muted">
                    {" "}
                    · {t.schedule[0] ?? "No schedule yet"}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  {t.full && (
                    <span className="text-accent text-xs font-semibold">Full</span>
                  )}
                  {t.ended && (
                    <span className="text-muted text-xs font-semibold">Event passed</span>
                  )}
                  <span className="text-muted text-xs">{STATUS[t.status]}</span>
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
      </div>

      {s.matched.length > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold">Accepted by both, not finished</h3>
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
        <div className="mt-4">
          <h3 className="font-semibold">Confirmed carpools</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {s.confirmed.map((i) => (
              <PersonLine key={i.id} item={i} />
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Suggested for you</h3>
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
          <p className="text-muted border-border mt-3 rounded-md border border-dashed p-4 text-sm">
            {s.activeTrips === 0
              ? live.length > 0 || s.draftTrips > 0
                ? "Activate a trip to see matches."
                : "Create a trip to see matches."
              : "No matches yet. New students are checked against your trip every time you open this page."}
          </p>
        )}
      </div>
    </section>
  );
}
