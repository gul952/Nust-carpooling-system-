import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Steps } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { TripForm } from "../TripForm";

export const metadata: Metadata = { title: "Create a trip" };

export default function NewTripPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-7 sm:px-8">
      <PageHeader title="Create a trip" />
      <div className="mt-5 mb-6">
        <Steps labels={["Schedule", "Locations", "Vehicle and fare"]} current={1} />
      </div>
      <Suspense
        fallback={
          <div aria-busy="true" className="bg-border/60 h-96 animate-pulse rounded-md" />
        }
      >
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  if (!student.mode) redirect("/dashboard");
  return (
    <TripForm
      canChooseRole={student.mode === "EITHER"}
      defaultRole={student.mode === "FIND" ? "FIND" : "OFFER"}
    />
  );
}
