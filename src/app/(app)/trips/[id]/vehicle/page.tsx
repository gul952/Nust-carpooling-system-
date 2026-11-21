import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Steps } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { tripMissingSteps } from "@/lib/trips/completeness";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";
import { TripError, getOwnedTrip } from "@/lib/trips/service";
import { VehicleFareForm } from "../../VehicleFareForm";

export const metadata: Metadata = { title: "Vehicle and fare" };

export default function VehiclePage({ params }: PageProps<"/trips/[id]/vehicle">) {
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
      <PageHeader
        title={
          trip.role === "OFFER" ? "Your vehicle and fare" : "Vehicle preference and fare"
        }
        lead={`${trip.tripType === "ONE_TIME" ? trip.eventName : "Regular commute"} · ${DIRECTION_LABEL[trip.direction]}`}
      />
      <div className="mt-5 mb-6">
        <Steps labels={["Schedule", "Locations", "Vehicle and fare"]} current={3} />
      </div>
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
