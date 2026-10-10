import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { TripForm } from "../TripForm";

export const metadata: Metadata = { title: "Create a trip" };

export default function NewTripPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">Create a trip</h1>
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
