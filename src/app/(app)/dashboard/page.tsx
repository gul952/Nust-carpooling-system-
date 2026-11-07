import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AvailabilityToggle } from "@/components/AvailabilityToggle";
import { ModePicker } from "@/components/ModePicker";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { MODE_LABEL, type Mode } from "@/lib/profile/labels";

export const metadata: Metadata = { title: "Dashboard" };

// With Cache Components the session is a request-time read, so it streams in behind Suspense
// while the static shell renders immediately.
export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <Suspense fallback={<Skeleton />}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your dashboard" className="animate-pulse">
      <div className="bg-border h-7 w-56 rounded" />
      <div className="bg-border/60 mt-8 h-48 rounded-md" />
    </div>
  );
}

async function DashboardContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  const first = student.name.split(" ")[0];

  if (!student.mode) {
    return (
      <section className="mx-auto max-w-lg">
        <h1 className="text-2xl font-bold tracking-tight">Welcome, {first}</h1>
        <p className="text-success mt-1 text-sm">NUST email verified ✓</p>
        <h2 className="mt-8 text-xl font-semibold">What are you looking for?</h2>
        <p className="text-muted mt-1 mb-4 text-sm">
          You can change this any time from your profile.
        </p>
        <ModePicker current={null} saveLabel="Continue" />
      </section>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Welcome, {first}</h1>
      <p className="text-success mt-1 text-sm">NUST email verified ✓</p>

      <section className="border-border bg-surface mt-8 rounded-md border p-5">
        <AvailabilityToggle initialActive={student.accountStatus === "ACTIVE"} />
      </section>

      <section className="border-border bg-surface mt-4 flex items-center justify-between gap-4 rounded-md border p-5">
        <div>
          <p className="text-muted text-sm">You are</p>
          <p className="font-semibold">{MODE_LABEL[student.mode as Mode]}</p>
        </div>
        <Link
          href="/profile#looking-for"
          className="text-brand text-sm font-medium underline"
        >
          Change
        </Link>
      </section>

      <section className="mt-4 grid gap-4 sm:grid-cols-2">
        <Link
          href="/trips"
          className="border-border bg-surface hover:border-brand rounded-md border p-5"
        >
          <p className="font-semibold">My trips</p>
          <p className="text-muted mt-1 text-sm">
            Create, activate and pause your trips.
          </p>
        </Link>
        <Link
          href="/matches"
          className="border-border bg-surface hover:border-brand rounded-md border p-5"
        >
          <p className="font-semibold">Matches</p>
          <p className="text-muted mt-1 text-sm">
            Anonymous students travelling your way, best matches first.
          </p>
        </Link>
      </section>
    </>
  );
}
