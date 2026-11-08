import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AvailabilityToggle } from "@/components/AvailabilityToggle";
import { DashboardSide } from "@/components/DashboardSide";
import { ModePicker } from "@/components/ModePicker";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDashboardSummary } from "@/lib/dashboard/summary";
import { getDb } from "@/lib/db";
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

  const summary = await getDashboardSummary(getDb(), {
    id: student.id,
    mode: student.mode as "OFFER" | "FIND" | "EITHER",
    accountStatus: student.accountStatus,
  });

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

      {student.role === "ADMIN" && (
        <p className="mt-4 text-sm">
          <Link href="/admin" className="text-brand font-medium underline">
            Open the admin area
          </Link>
        </p>
      )}
      {student.accountStatus !== "ACTIVE" && (
        <p role="status" className="border-accent mt-4 rounded-md border p-4 text-sm">
          Your carpool availability is off, so you are hidden from matching and see no
          suggestions. Turn it on above whenever you are ready.
        </p>
      )}
      {summary.totals.needsReply > 0 && (
        <p
          role="status"
          className="border-accent bg-surface mt-4 rounded-md border p-4 text-sm"
        >
          <span className="font-semibold">
            {summary.totals.needsReply} request
            {summary.totals.needsReply === 1 ? "" : "s"} waiting for your reply.
          </span>{" "}
          <Link href="/requests" className="text-brand underline">
            Open Requests
          </Link>
        </p>
      )}

      {summary.sides.map((side) => (
        <DashboardSide key={side.side} summary={side} either={summary.sides.length > 1} />
      ))}
    </>
  );
}
