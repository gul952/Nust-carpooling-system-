import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MatchActions } from "@/components/MatchActions";
import { MatchCard } from "@/components/MatchCard";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { listMyMatches, type MatchItem } from "@/lib/matching/reveal";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";

export const metadata: Metadata = { title: "Requests" };

export default function RequestsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <Suspense fallback={<Skeleton />}>
        <RequestsContent />
      </Suspense>
    </main>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your requests" className="animate-pulse">
      <div className="bg-border h-7 w-48 rounded" />
      <div className="bg-border/60 mt-8 h-40 rounded-md" />
    </div>
  );
}

const DEGREE = { BACHELORS: "Bachelor's", MASTERS: "Master's" } as const;

function Section({
  title,
  hint,
  items,
}: {
  title: string;
  hint?: string;
  items: MatchItem[];
}) {
  if (items.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold">
        {title} <span className="text-muted text-base font-normal">({items.length})</span>
      </h2>
      {hint && <p className="text-muted mt-1 text-sm">{hint}</p>}
      <ul className="mt-4 flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.id}>
            <Item item={item} />
          </li>
        ))}
      </ul>
    </section>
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
    <article className="border-success bg-surface rounded-md border p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{p.name}</h3>
          <p className="text-muted text-sm">
            {p.department} · Batch {p.batch} · {DEGREE[p.degreeLevel]}
          </p>
        </div>
        <p className="border-success text-success rounded-full border px-3 py-1 text-sm font-semibold">
          {confirmed ? "Confirmed" : "Both accepted"} · {item.score}%
        </p>
      </header>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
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
        <dd>
          <a
            className="text-brand underline"
            href={`mailto:${p.email}?subject=NUST%20Carpool`}
          >
            {p.email}
          </a>
        </dd>
      </dl>

      <p className="text-muted mt-4 text-sm">
        Agree the exact pickup point, timing and fare by email.{" "}
        {!confirmed &&
          item.mySide === "SEEKER" &&
          "The student offering the ride confirms the carpool once you have agreed. "}
      </p>
      <div className="mt-4">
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
  const visible = incoming.length + outgoing.length + matched.length + confirmed.length;

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Requests</h1>
      <p className="text-muted mt-1 text-sm">
        The more you commit, the more is shown: a name and email appear only after you
        both accept.
      </p>

      {visible === 0 && (
        <p className="border-border text-muted mt-8 rounded-md border border-dashed p-5 text-sm">
          Nothing here yet. Find a student on the{" "}
          <Link href="/matches" className="text-brand underline">
            Matches
          </Link>{" "}
          page and press Request match.
        </p>
      )}
      <Section
        title="Waiting for your reply"
        hint="Their name and email stay hidden until you accept."
        items={incoming}
      />
      <Section
        title="Both accepted"
        hint="Profiles are visible. Email each other to agree the details, then the student offering the ride confirms."
        items={matched}
      />
      <Section title="Confirmed carpools" items={confirmed} />
      <Section title="Waiting for them" items={outgoing} />
    </>
  );
}
