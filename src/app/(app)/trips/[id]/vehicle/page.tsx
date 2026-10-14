import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { tripMissingSteps } from "@/lib/trips/completeness";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";
import { TripError, getOwnedTrip } from "@/lib/trips/service";
import { VehicleFareForm } from "../../VehicleFareForm";

export const metadata: Metadata = { title: "Vehicle and fare" };

export default function VehiclePage({ params }: PageProps<"/trips/[id]/vehicle">) {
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
  params: PageProps<"/trips/[id]/vehicle">["params"];
}) {
  const { id } = await params;
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  const trip = await getOwnedTrip(getDb(), student.id, id).catch((e) => {
    if (e instanceof TripError) notFound();
    throw e;
  });
  const others = tripMissingSteps(trip).filter((s) => s !== "VEHICLE_FARE");

  return (
    <>
      <p className="text-muted text-sm">
        Step 3 of 3 · Schedule and locations done before this
      </p>
      <h1 className="mt-1 mb-1 text-2xl font-bold tracking-tight">
        {trip.role === "OFFER" ? "Your vehicle and fare" : "Vehicle preference and fare"}
      </h1>
      <p className="text-muted mb-8 text-sm">
        {trip.tripType === "ONE_TIME" ? trip.eventName : "Regular commute"} ·{" "}
        {DIRECTION_LABEL[trip.direction]}
      </p>
      <VehicleFareForm
        tripId={trip.id}
        role={trip.role}
        live={trip.status !== "DRAFT"}
        canActivate={others.length === 0}
        initial={{
          vehicleType: trip.vehicleType ?? "",
          seats: trip.totalSeats ?? 2,
          vehiclePreference: trip.vehiclePreference ?? "",
          fareMin: trip.fareMin === null ? "" : String(trip.fareMin),
          fareMax: trip.fareMax === null ? "" : String(trip.fareMax),
        }}
      />
    </>
  );
}
