import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Steps } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { locationsStateFromRows } from "@/lib/trips/locations-form";
import { getPlaces } from "@/lib/trips/places-cache";
import { tripMissingSteps } from "@/lib/trips/completeness";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";
import { TripError, getOwnedTrip, getTripLocations } from "@/lib/trips/service";
import { LocationsForm } from "../../LocationsForm";

export const metadata: Metadata = { title: "Trip locations" };

export default function TripLocationsPage({
  params,
}: PageProps<"/trips/[id]/locations">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-7 sm:px-8">
      <Suspense
        fallback={
          <div
            aria-busy="true"
            aria-label="Loading"
            className="bg-border/60 h-96 animate-pulse rounded-md"
          />
        }
      >
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({
  params,
}: {
  params: PageProps<"/trips/[id]/locations">["params"];
}) {
  const { id } = await params;
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  const db = getDb();
  const notMine = (e: unknown): never => {
    if (e instanceof TripError) notFound();
    throw e;
  };
  const trip = await getOwnedTrip(db, student.id, id).catch(notMine);
  const [rows, places] = await Promise.all([
    getTripLocations(db, student.id, id).catch(notMine),
    getPlaces(),
  ]);

  return (
    <>
      <PageHeader
        title="Where do you travel?"
        lead={`${trip.tripType === "ONE_TIME" ? trip.eventName : "Regular commute"} · ${DIRECTION_LABEL[trip.direction]}`}
      />
      <div className="mt-5 mb-6">
        <Steps labels={["Schedule", "Locations", "Vehicle and fare"]} current={2} />
      </div>
      <LocationsForm
        tripId={trip.id}
        role={trip.role}
        direction={trip.direction}
        places={places}
        initial={locationsStateFromRows(trip.direction, rows)}
        canActivate={
          trip.status === "DRAFT" &&
          tripMissingSteps(trip).every((s) => s === "LOCATIONS")
        }
      />
    </>
  );
}
