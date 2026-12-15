import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { MatchActions } from "@/components/MatchActions";
import { MatchCard } from "@/components/MatchCard";
import { ContactButtons } from "@/components/ContactButtons";
import { LiveUpdates } from "@/components/nav/LiveUpdates";
import { RefreshButton } from "@/components/RefreshButton";
import { Tabs } from "@/components/Tabs";
import { Alert, CheckIcon, Chip, Disclosure, PageHeader } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { listMyMatches, type MatchItem } from "@/lib/matching/reveal";
import { getRequestsStamp } from "@/lib/nav/counts";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";
import { formatFareRange } from "@/lib/trips/vehicle-fare";

export const metadata: Metadata = { title: "Requests" };

export default function RequestsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:px-8">
      <Suspense fallback={<Skeleton />}>
        <RequestsContent />
      </Suspense>
    </main>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your requests" className="animate-pulse">
      <div className="bg-border h-8 w-48 rounded" />
      <div className="bg-border/60 mt-8 h-40 rounded-md" />
    </div>
  );
}

const DEGREE = { BACHELORS: "Bachelor's", MASTERS: "Master's" } as const;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function Pane({
  hint,
  items,
  empty,
}: {
  hint?: string;
  items: MatchItem[];
  empty: ReactNode;
}) {
  if (items.length === 0)
    return (
      <p className="border-border bg-background/60 text-muted rounded-md border border-dashed p-6 text-sm">
        {empty}
      </p>
    );
  return (
    <>
      {hint && <p className="text-muted mb-4 text-sm">{hint}</p>}
      <ul className="grid items-start gap-4 lg:grid-cols-2">
        {items.map((item) => (
          <li key={item.id}>
            <Item item={item} />
          </li>
        ))}
      </ul>
    </>
  );
}

/** Why Accept is switched off on a request that is still open. Declining and withdrawing keep working. */
function Unavailable({
  why,
  incoming,
}: {
  why: "FULL" | "CHANGED";
  /** Someone else sent it (so it can be declined); otherwise the student sent it (so it can be withdrawn). */
  incoming: boolean;
}) {
  return (
    <Alert tone="warning">
      {why === "FULL"
        ? "This ride is full now, so it can't be accepted."
        : "One of the two trips or profiles changed, so this pair no longer matches and it can't be accepted."}{" "}
      {incoming
        ? "You can decline it to clear it."
        : "You can withdraw your request to clear it."}
    </Alert>
  );
}

function Item({ item }: { item: MatchItem }) {
  const open = ["REQUEST_SENT", "PENDING", "SYSTEM_SUGGESTED"].includes(item.status);
  if (!item.other.revealed) {
    return (
      <MatchCard
        as="h2"
        card={item.other.card}
        notice={
          item.unavailable && (
            <Unavailable why={item.unavailable} incoming={item.awaitingYou} />
          )
        }
        footer={
          <MatchActions
            matchId={item.id}
            actions={item.actions}
            cancelKind={open ? "open" : "matched"}
          />
        }
      />
    );
  }
  const p = item.other.profile;
  const confirmed = item.status === "CONFIRMED";
  const fare = p.trip.fare ? formatFareRange(p.trip.fare.min, p.trip.fare.max) : null;
  const tripName = p.trip.event
    ? `${p.trip.event.name} (${p.trip.event.date})`
    : "regular commute";
  const emailBody = [
    `Hi ${p.name.split(" ")[0]},`,
    "",
    `We matched on NUST Carpool for the ${tripName}, ${DIRECTION_LABEL[p.trip.direction].toLowerCase()}.`,
    ...(p.trip.schedule.length > 0 ? ["", ...p.trip.schedule] : []),
    "",
    "Could we agree the exact pickup point, timing and fare?",
    "",
    "Thanks!",
  ].join("\n");
  return (
    <article className="border-border bg-surface border-t-success rounded-md border border-t-4 p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div
            aria-hidden
            className="bg-brand border-accent grid size-12 shrink-0 place-items-center rounded-full border-[3px] font-serif text-lg font-bold text-white sm:size-14 sm:text-xl"
          >
            {initials(p.name)}
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-semibold sm:text-2xl">{p.name}</h2>
            <p className="text-muted text-sm">
              {p.department} · Batch {p.batch} · {DEGREE[p.degreeLevel]}
            </p>
            <p className="mt-1.5 flex flex-wrap gap-2">
              <Chip tone="success">
                {confirmed ? "Confirmed" : "Accepted, not finished"}
              </Chip>
              <Chip tone="info">
                <CheckIcon /> Verified NUST email
              </Chip>
            </p>
          </div>
        </div>
        <p className="text-center">
          <span className="text-brand font-serif text-3xl leading-none font-bold sm:text-4xl">
            {item.score}
            <span className="text-xl">%</span>
          </span>
          <span className="text-muted block text-xs font-semibold tracking-wide uppercase">
            match
          </span>
        </p>
      </header>

      <p className="mt-3 text-sm">
        <span className="text-muted">University email: </span>
        <a
          className="text-brand font-semibold break-all underline"
          href={`mailto:${p.email}?subject=NUST%20Carpool`}
        >
          {p.email}
        </a>
      </p>
      {fare && (
        <p className="mt-1 text-sm">
          <span className="text-muted">
            {p.trip.role === "OFFER" ? "Their fare: " : "They'd pay: "}
          </span>
          <span className="font-semibold">{fare}</span>
        </p>
      )}

      <Disclosure summary="Trip details" className="mt-1">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-muted">Trip</dt>
          <dd>
            {p.trip.role === "OFFER" ? "Offering a ride" : "Looking for a ride"} ·{" "}
            {p.trip.event
              ? `${p.trip.event.name} (${p.trip.event.date})`
              : "Regular commute"}{" "}
            · {DIRECTION_LABEL[p.trip.direction]}
          </dd>
          <dt className="text-muted">Times</dt>
          <dd>
            <ul className="flex flex-col gap-0.5">
              {p.trip.schedule.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </dd>
          <dt className="text-muted">Area</dt>
          <dd>
            {p.trip.areas.home} → {p.trip.areas.campus}
          </dd>
          <dt className="text-muted">Vehicle</dt>
          <dd>
            {p.trip.role === "OFFER"
              ? `${p.trip.vehicle.type === "MOTORBIKE" ? "Motorbike" : "Car"} · ${p.trip.vehicle.seatsAvailable} seat${p.trip.vehicle.seatsAvailable === 1 ? "" : "s"} free`
              : "Looking for a ride"}
          </dd>
          {fare && (
            <>
              <dt className="text-muted">Fare range</dt>
              <dd>{fare}</dd>
            </>
          )}
        </dl>
      </Disclosure>

      <div className="mt-3">
        <Alert tone="info">
          Shown only because you both accepted. Agree the exact pickup point, timing and
          fare by email; the email below opens already written.
        </Alert>
      </div>
      <div className="mt-3 flex flex-wrap items-start gap-3">
        <ContactButtons
          email={p.email}
          subject="NUST Carpool: our carpool"
          body={emailBody}
        />
        <MatchActions matchId={item.id} actions={item.actions} cancelKind="matched" />
      </div>
    </article>
  );
}

async function RequestsContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  const items = await listMyMatches(getDb(), student.id);
  const stamp = await getRequestsStamp(getDb(), student.id);
  const updatedAt = new Date().toISOString();
  const isOpen = (i: MatchItem) =>
    ["REQUEST_SENT", "PENDING", "SYSTEM_SUGGESTED"].includes(i.status);

  // "Incoming" is every open request this student has not answered, including one that can no
  // longer be accepted (its ride filled up): it is still theirs to decline, with the reason shown.
  const incoming = items.filter((i) => i.awaitingYou);
  const outgoing = items.filter((i) => isOpen(i) && !i.awaitingYou);
  const matched = items.filter((i) => i.status === "MUTUALLY_ACCEPTED");
  const confirmed = items.filter((i) => i.status === "CONFIRMED");
  const done = matched.length + confirmed.length;

  const toMatches = (
    <>
      Nothing here yet. Find a student on the{" "}
      <Link href="/matches" className="text-brand font-semibold underline">
        Matches
      </Link>{" "}
      page and press Request match.
    </>
  );

  return (
    <>
      <PageHeader
        title="Requests"
        lead="The more you commit, the more is shown: a name and email appear only after you both accept."
        action={<RefreshButton updatedAt={updatedAt} />}
      />
      <div className="mt-6">
        <LiveUpdates watch="requests" since={stamp} />
        <Tabs
          label="Requests"
          initial={
            incoming.length > 0
              ? "incoming"
              : done > 0
                ? "confirmed"
                : outgoing.length > 0
                  ? "sent"
                  : "incoming"
          }
          tabs={[
            {
              id: "incoming",
              label: "Incoming",
              count: incoming.length,
              content: (
                <Pane
                  hint="Their name and email stay hidden until you accept."
                  items={incoming}
                  empty={
                    items.length === 0
                      ? toMatches
                      : "No requests are waiting for your reply."
                  }
                />
              ),
            },
            {
              id: "sent",
              label: "Sent",
              count: outgoing.length,
              content: (
                <Pane
                  hint="Waiting for them to answer. You can withdraw a request at any time. A request nobody answers for 7 days is removed."
                  items={outgoing}
                  empty={toMatches}
                />
              ),
            },
            {
              id: "confirmed",
              label: "Confirmed",
              count: done,
              content: (
                <div className="flex flex-col gap-8">
                  {matched.length > 0 && (
                    <section>
                      <h2 className="text-lg font-semibold">
                        Accepted by both, not finished
                      </h2>
                      <p className="text-muted mt-1 mb-4 text-sm">
                        You both accepted earlier but the seat was not taken yet. Press
                        Confirm carpool to finish.
                      </p>
                      <Pane items={matched} empty="" />
                    </section>
                  )}
                  <Pane
                    items={confirmed}
                    empty={
                      matched.length > 0
                        ? "No other confirmed carpools."
                        : "No confirmed carpools yet. When someone accepts your request, the carpool is confirmed here."
                    }
                  />
                </div>
              ),
            },
          ]}
        />
      </div>
    </>
  );
}
