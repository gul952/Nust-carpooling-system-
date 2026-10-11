import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { locationsStateFromRows } from "@/lib/trips/locations-form";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";
import {
  TripError,
  getOwnedTrip,
  getTripLocations,
  listPlaces,
} from "@/lib/trips/service";
import { LocationsForm } from "../../LocationsForm";

export const metadata: Metadata = { title: "Trip locations" };

export default function TripLocationsPage({
  params,
}: PageProps<"/trips/[id]/locations">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <Suspense
        fallback={
          <div aria-busy="true" className="bg-border/60 h-96 animate-pulse rounded-md" />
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
    listPlaces(db),
  ]);

  return (
    <>
      <p className="text-muted text-sm">
        Step 2 of 3 · Schedule done · Vehicle and fare come next
      </p>
      <h1 className="mt-1 mb-1 text-2xl font-bold tracking-tight">
        Where do you travel?
      </h1>
      <p className="text-muted mb-8 text-sm">
        {trip.tripType === "ONE_TIME" ? trip.eventName : "Regular commute"} ·{" "}
        {DIRECTION_LABEL[trip.direction]}
      </p>
      <LocationsForm
        tripId={trip.id}
        role={trip.role}
        direction={trip.direction}
        places={places}
        initial={locationsStateFromRows(trip.direction, rows)}
      />
    </>
  );
}
