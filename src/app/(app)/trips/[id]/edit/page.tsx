import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Steps } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { tripMissingSteps } from "@/lib/trips/completeness";
import { formStateFromTrip } from "@/lib/trips/form";
import { TripError, getOwnedTrip } from "@/lib/trips/service";
import { TripForm } from "../../TripForm";

export const metadata: Metadata = { title: "Edit trip" };

export default function EditTripPage({ params }: PageProps<"/trips/[id]/edit">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-7 sm:px-8">
      <PageHeader title="Edit trip" />
      <div className="mt-5 mb-6">
        <Steps labels={["Schedule", "Locations", "Vehicle and fare"]} current={1} />
      </div>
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

async function Content({ params }: { params: PageProps<"/trips/[id]/edit">["params"] }) {
  const { id } = await params;
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  if (!student.mode) redirect("/dashboard");
  const trip = await getOwnedTrip(getDb(), student.id, id).catch((e) => {
    if (e instanceof TripError) notFound();
    throw e;
  });
  return (
    <TripForm
      tripId={trip.id}
      canChooseRole={student.mode === "EITHER" && trip.status === "DRAFT"}
      defaultRole={trip.role}
      initial={formStateFromTrip(trip)}
      canActivate={
        trip.status === "DRAFT" && tripMissingSteps(trip).every((s) => s === "SCHEDULE")
      }
    />
  );
}
