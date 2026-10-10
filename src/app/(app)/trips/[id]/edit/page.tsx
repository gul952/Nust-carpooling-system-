import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { formStateFromTrip } from "@/lib/trips/form";
import { TripError, getOwnedTrip } from "@/lib/trips/service";
import { TripForm } from "../../TripForm";

export const metadata: Metadata = { title: "Edit trip" };

export default function EditTripPage({ params }: PageProps<"/trips/[id]/edit">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Edit trip</h1>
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
    />
  );
}
