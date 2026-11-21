import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TripStatusButton } from "@/components/TripStatusButton";
import { CheckIcon, Chip, EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import {
  STEP_LABEL,
  stepHref,
  tripMissingSteps,
  type TripStep,
} from "@/lib/trips/completeness";
import { describeLocations } from "@/lib/trips/locations";
import { DIRECTION_LABEL, describeSchedule } from "@/lib/trips/schedule";
import { listTrips } from "@/lib/trips/service";
import { formatFareRange } from "@/lib/trips/vehicle-fare";
import { DeleteTripButton } from "./DeleteTripButton";

export const metadata: Metadata = { title: "My trips" };

const textLink =
  "text-brand text-sm font-semibold underline underline-offset-2 hover:text-night";

export default function TripsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-7 sm:px-8">
      <Suspense
        fallback={
          <div
            aria-busy="true"
            aria-label="Loading your trips"
            className="bg-border/60 h-64 animate-pulse rounded-md"
          />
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

const STEPS: TripStep[] = ["SCHEDULE", "LOCATIONS", "VEHICLE_FARE"];
const VEHICLE_LABEL = {
  CAR: "Car",
  MOTORBIKE: "Motorbike",
  EITHER: "Either vehicle",
} as const;

async function TripsContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  if (!student.mode) redirect("/dashboard");
  const trips = await listTrips(getDb(), student.id);

  return (
    <>
      <PageHeader
        title="My trips"
        lead="A trip tells us when and where you travel to or from NUST. Matches are built from your active trips."
        action={
          <Link href="/trips/new" className={buttonClass("primary")}>
            Create a trip
          </Link>
        }
      />

      {trips.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="You haven't created a trip yet."
            action={
              <Link href="/trips/new" className={buttonClass("primary")}>
                Create your first trip
              </Link>
            }
          >
            It only takes three short steps: schedule, locations, then vehicle and fare.
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {trips.map((t) => {
            const lines = describeSchedule(t.schedule);
            const where = describeLocations(t.direction, t.locations);
            const missing = tripMissingSteps(t);
            const full =
              t.role === "OFFER" && t.status === "ACTIVE" && t.seatsAvailable === 0;
            const badge =
              t.status === "DRAFT"
                ? "Draft"
                : t.status === "ACTIVE"
                  ? full
                    ? "Active · Full"
                    : "Active"
                  : "Paused";
            const tone =
              t.status === "DRAFT"
                ? "warning"
                : t.status === "ACTIVE"
                  ? "success"
                  : "neutral";

            return (
              <li
                key={t.id}
                className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-semibold">
                      {t.tripType === "ONE_TIME" ? t.eventName : "Regular commute"}
                    </h2>
                    <p className="text-muted text-sm">
                      {t.role === "OFFER" ? "Offering a ride" : "Looking for a ride"} ·{" "}
                      {DIRECTION_LABEL[t.direction]}
                      {t.eventDate && ` · ${formatDate(t.eventDate)}`}
                    </p>
                  </div>
                  <Chip tone={tone}>{badge}</Chip>
                </div>

                <ul className="mt-3 flex flex-col gap-1 text-sm">
                  {lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                {where && (
                  <p className="mt-2 text-sm">
                    <span className="text-muted">Area: </span>
                    {where.home}
                    <span className="text-muted"> · NUST: </span>
                    {where.campus}
                  </p>
                )}
                {t.fareMin !== null && t.fareMax !== null && (
                  <p className="mt-2 text-sm">
                    <span className="text-muted">
                      {t.role === "OFFER"
                        ? `${t.vehicleType === "MOTORBIKE" ? "Motorbike" : "Car"} · ${t.seatsAvailable} of ${t.totalSeats} seat${t.totalSeats === 1 ? "" : "s"} free`
                        : `Prefers: ${t.vehiclePreference ? VEHICLE_LABEL[t.vehiclePreference] : "—"}`}
                      {" · "}
                    </span>
                    Fare {formatFareRange(t.fareMin, t.fareMax)}
                    <span className="text-muted"> (only you can see this)</span>
                  </p>
                )}

                {t.status === "DRAFT" && (
                  <div className="border-border bg-warning-tint mt-3 rounded-md border p-3 text-sm">
                    <p className="font-medium">
                      {missing.length === 0
                        ? "Ready to activate"
                        : "Finish setting up this trip"}
                    </p>
                    <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      {STEPS.map((step) => {
                        const done = !missing.includes(step);
                        return (
                          <li key={step}>
                            {done ? (
                              <span className="text-success inline-flex items-center gap-1 font-medium">
                                <CheckIcon /> {STEP_LABEL[step]}
                              </span>
                            ) : (
                              <Link href={stepHref(t.id, step)} className={textLink}>
                                ○ {STEP_LABEL[step]}
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    <p className="text-muted mt-1 text-xs">
                      A trip is only matched with other students once it is activated.
                    </p>
                  </div>
                )}

                <div className="border-border mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4">
                  {(t.status !== "DRAFT" || missing.length === 0) && (
                    <TripStatusButton tripId={t.id} status={t.status} />
                  )}
                  {t.status === "DRAFT" && missing.length > 0 && (
                    <Link
                      href={stepHref(t.id, missing[0])}
                      className={buttonClass("primary")}
                    >
                      Continue setup
                    </Link>
                  )}
                  <Link href={`/trips/${t.id}/edit`} className={textLink}>
                    Schedule
                  </Link>
                  <Link href={`/trips/${t.id}/locations`} className={textLink}>
                    Locations
                  </Link>
                  <Link href={`/trips/${t.id}/vehicle`} className={textLink}>
                    Vehicle and fare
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
