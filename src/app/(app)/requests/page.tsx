import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { MatchActions } from "@/components/MatchActions";
import { MatchCard } from "@/components/MatchCard";
import { Tabs } from "@/components/Tabs";
import { Alert, CheckIcon, Chip, PageHeader, buttonClass } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { listMyMatches, type MatchItem } from "@/lib/matching/reveal";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";

export const metadata: Metadata = { title: "Requests" };

export default function RequestsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-7 sm:px-8">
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
      <ul className="flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.id}>
            <Item item={item} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Item({ item }: { item: MatchItem }) {
  const open = ["REQUEST_SENT", "PENDING", "SYSTEM_SUGGESTED"].includes(item.status);
  if (!item.other.revealed) {
    return (
      <MatchCard
        card={item.other.card}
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
  return (
    <article className="border-border bg-surface border-t-success rounded-md border border-t-4 p-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            aria-hidden
            className="bg-brand border-accent grid size-14 shrink-0 place-items-center rounded-full border-[3px] font-serif text-xl font-bold text-white"
          >
            {initials(p.name)}
          </div>
          <div>
            <h3 className="text-2xl font-semibold">{p.name}</h3>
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
          <span className="text-brand font-serif text-4xl leading-none font-bold">
            {item.score}
            <span className="text-xl">%</span>
          </span>
          <span className="text-muted block text-xs font-semibold tracking-wide uppercase">
            match
          </span>
        </p>
      </header>

      <dl className="mt-5 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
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
        <dt className="text-muted">University email</dt>
        <dd className="font-semibold break-all">{p.email}</dd>
      </dl>

      <div className="mt-4">
        <Alert tone="info">
          Shown only because you both accepted. Agree the exact pickup point, timing and
          fare by email.
        </Alert>
      </div>
      <div className="mt-4 flex flex-wrap items-start gap-3">
        <a
          className={buttonClass("primary")}
          href={`mailto:${p.email}?subject=NUST%20Carpool`}
        >
          Contact via university email
        </a>
        <MatchActions matchId={item.id} actions={item.actions} cancelKind="matched" />
      </div>
    </article>
  );
}

async function RequestsContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  const items = await listMyMatches(getDb(), student.id);
  const isOpen = (i: MatchItem) =>
    ["REQUEST_SENT", "PENDING", "SYSTEM_SUGGESTED"].includes(i.status);

  const incoming = items.filter((i) => isOpen(i) && i.actions.accept);
  const outgoing = items.filter((i) => isOpen(i) && !i.actions.accept);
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
      />
      <div className="mt-6">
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
                  hint="Waiting for them to answer. You can withdraw a request at any time."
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
