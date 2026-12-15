import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionMenu, menuItem } from "@/components/ActionMenu";
import { Tabs } from "@/components/Tabs";
import { TripStatusButton } from "@/components/TripStatusButton";
import {
  Alert,
  CheckIcon,
  Chip,
  Disclosure,
  EmptyState,
  PageHeader,
  buttonClass,
} from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import {
  STEP_LABEL,
  stepHref,
  tripMissingSteps,
  type TripStep,
} from "@/lib/trips/completeness";
import { modeAllows } from "@/lib/profile/mode";
import { describeLocations } from "@/lib/trips/locations";
import { DIRECTION_LABEL, describeSchedule } from "@/lib/trips/schedule";
import { tripNumbers } from "@/lib/trips/label";
import { listTrips } from "@/lib/trips/service";
import { formatFareRange } from "@/lib/trips/vehicle-fare";
import { DeleteTripButton } from "./DeleteTripButton";

export const metadata: Metadata = { title: "My trips" };

const textLink =
  "text-brand text-sm font-semibold underline underline-offset-2 hover:text-night";

export default function TripsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:px-8">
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

type Trip = Awaited<ReturnType<typeof listTrips>>[number];

function TripCard({ t, n }: { t: Trip; n: number | undefined }) {
  const lines = describeSchedule(t.schedule);
  const where = describeLocations(t.direction, t.locations);
  const missing = tripMissingSteps(t);
  const full = t.role === "OFFER" && t.status === "ACTIVE" && t.seatsAvailable === 0;
  const badge =
    t.status === "DRAFT"
      ? "Draft"
      : t.status === "ACTIVE"
        ? full
          ? "Active · Full"
          : "Active"
        : "Paused";
  const tone =
    t.status === "DRAFT" ? "warning" : t.status === "ACTIVE" ? "success" : "neutral";

  return (
    <li className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          {n && <p className="text-muted text-xs font-semibold uppercase">Trip {n}</p>}
          <h2 className="text-lg font-semibold">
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

      {lines[0] && <p className="mt-2 text-sm">{lines[0]}</p>}

      {t.status === "DRAFT" && (
        <div className="border-border bg-warning-tint mt-3 rounded-md border p-3 text-sm">
          <p className="font-medium">
            {missing.length === 0 ? "Ready to activate" : "Finish setting up this trip"}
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

      <div className="mt-3 flex flex-wrap items-start gap-3">
        {(t.status !== "DRAFT" || missing.length === 0) && (
          <TripStatusButton tripId={t.id} status={t.status} />
        )}
        {t.status === "DRAFT" && missing.length > 0 && (
          <Link href={stepHref(t.id, missing[0])} className={buttonClass("primary")}>
            Continue setup
          </Link>
        )}
        <ActionMenu label="Edit trip">
          <Link href={`/trips/${t.id}/edit`} className={menuItem}>
            Schedule
          </Link>
          <Link href={`/trips/${t.id}/locations`} className={menuItem}>
            Locations
          </Link>
          <Link href={`/trips/${t.id}/vehicle`} className={menuItem}>
            Vehicle and fare
          </Link>
          <div className="border-border my-1 border-t" />
          <DeleteTripButton tripId={t.id} />
        </ActionMenu>
      </div>

      <Disclosure summary="Trip details" className="border-border mt-3 border-t pt-1">
        <ul className="flex flex-col gap-1 text-sm">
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
            <span className="text-muted"> (shown only to students you both accept)</span>
          </p>
        )}
      </Disclosure>
    </li>
  );
}

function TripList({ trips, numbers }: { trips: Trip[]; numbers: Map<string, number> }) {
  return (
    <ul className="grid items-start gap-4 lg:grid-cols-2">
      {trips.map((t) => (
        <TripCard key={t.id} t={t} n={numbers.get(t.id)} />
      ))}
    </ul>
  );
}

async function TripsContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  if (!student.mode) redirect("/dashboard");
  const all = await listTrips(getDb(), student.id);
  const numbers = tripNumbers(all);
  // Trips on a side the profile switched off are kept, but not listed or matched.
  const trips = all.filter((t) => modeAllows(student.mode, t.role));
  const hidden = all.length - trips.length;
  // With one trip its own card already says "Ready to activate"; with several, a finished draft is
  // easy to miss (it may even be on the other tab), so it is also called out at the top.
  const ready =
    trips.length > 1
      ? trips.filter((t) => t.status === "DRAFT" && tripMissingSteps(t).length === 0)
      : [];
  const offers = trips.filter((t) => t.role === "OFFER");
  const finds = trips.filter((t) => t.role === "FIND");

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

      {hidden > 0 && (
        <p className="text-muted mt-3 text-sm">
          {hidden} trip{hidden === 1 ? "" : "s"} on the side you switched off{" "}
          {hidden === 1 ? "is" : "are"} kept but hidden. Choose &ldquo;Either&rdquo; in
          your{" "}
          <Link
            href="/profile#looking-for"
            className="text-brand font-semibold underline"
          >
            profile
          </Link>{" "}
          to see {hidden === 1 ? "it" : "them"} again.
        </p>
      )}

      {ready.length > 0 && (
        <div className="mt-4" data-testid="ready-to-activate">
          <Alert tone="warning">
            <p className="font-semibold">
              {ready.length === 1
                ? "One trip is finished but not live yet."
                : `${ready.length} trips are finished but not live yet.`}{" "}
              Nobody can match with a trip until it is activated.
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {ready.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3">
                  <span>
                    {numbers.get(t.id) ? `Trip ${numbers.get(t.id)}: ` : ""}
                    {t.tripType === "ONE_TIME" ? t.eventName : "Regular commute"}
                  </span>
                  <TripStatusButton tripId={t.id} status={t.status} />
                </li>
              ))}
            </ul>
          </Alert>
        </div>
      )}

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
      ) : offers.length > 0 && finds.length > 0 ? (
        <div className="mt-6">
          <Tabs
            label="My trips by side"
            tabs={[
              {
                id: "OFFER",
                label: "Rides I offer",
                count: offers.length,
                content: <TripList trips={offers} numbers={numbers} />,
              },
              {
                id: "FIND",
                label: "Rides I need",
                count: finds.length,
                content: <TripList trips={finds} numbers={numbers} />,
              },
            ]}
          />
        </div>
      ) : (
        <div className="mt-6">
          <TripList trips={trips} numbers={numbers} />
        </div>
      )}
    </>
  );
}
