import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { describeLocations } from "@/lib/trips/locations";
import { DIRECTION_LABEL, describeSchedule } from "@/lib/trips/schedule";
import { listTrips } from "@/lib/trips/service";
import { DeleteTripButton } from "./DeleteTripButton";

export const metadata: Metadata = { title: "My trips" };

const linkBtn =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export default function TripsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <Suspense
        fallback={
          <div aria-busy="true" className="bg-border/60 h-64 animate-pulse rounded-md" />
        }
      >
        <TripsContent />
      </Suspense>
    </main>
  );
}

const formatDate = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

async function TripsContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  if (!student.mode) redirect("/dashboard");
  const trips = await listTrips(getDb(), student.id);

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">My trips</h1>
        <Link href="/trips/new" className={linkBtn}>
          Create a trip
        </Link>
      </div>

      {trips.length === 0 ? (
        <div className="border-border mt-8 rounded-md border border-dashed p-8 text-center">
          <p className="font-medium">You haven&apos;t created a trip yet.</p>
          <p className="text-muted mt-1 text-sm">
            A trip tells us when you travel to or from NUST. Matches are built from your
            trips.
          </p>
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {trips.map((t) => {
            const lines = describeSchedule(t.schedule);
            const where = describeLocations(t.direction, t.locations);
            return (
              <li key={t.id} className="border-border bg-surface rounded-md border p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">
                      {t.tripType === "ONE_TIME" ? t.eventName : "Regular commute"}
                    </h2>
                    <p className="text-muted text-sm">
                      {t.role === "OFFER" ? "Offering a ride" : "Looking for a ride"} ·{" "}
                      {DIRECTION_LABEL[t.direction]}
                      {t.eventDate && ` · ${formatDate(t.eventDate)}`}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      t.status === "DRAFT"
                        ? "border-accent text-foreground"
                        : "border-border text-muted"
                    }`}
                  >
                    {t.status === "DRAFT"
                      ? "Draft"
                      : t.status === "ACTIVE"
                        ? "Active"
                        : "Paused"}
                  </span>
                </div>
                <ul className="mt-3 flex flex-col gap-1 text-sm">
                  {lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                {where ? (
                  <p className="mt-2 text-sm">
                    <span className="text-muted">Area: </span>
                    {where.home}
                    <span className="text-muted"> · NUST: </span>
                    {where.campus}
                  </p>
                ) : (
                  <p className="text-muted mt-2 text-sm">No locations yet.</p>
                )}
                {t.status === "DRAFT" && (
                  <p className="text-muted mt-3 text-xs">
                    Draft: Schedule ✓ · Locations {where ? "✓" : "○"} · Vehicle and fare ○
                    (next step). A trip can only be matched once all steps are done.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Link
                    href={`/trips/${t.id}/locations`}
                    className="text-brand focus-visible:outline-brand text-sm font-medium underline focus-visible:outline-2"
                  >
                    {where ? "Locations" : "Add locations"}
                  </Link>
                  <Link
                    href={`/trips/${t.id}/edit`}
                    className="text-brand focus-visible:outline-brand text-sm font-medium underline focus-visible:outline-2"
                  >
                    Edit
                  </Link>
                  <DeleteTripButton tripId={t.id} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
