import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AvailabilityToggle } from "@/components/AvailabilityToggle";
import { DashboardSide } from "@/components/DashboardSide";
import { ModePicker } from "@/components/ModePicker";
import { MotionChoice } from "@/components/stage/MotionChoice";
import { Alert, CheckIcon, Chip, PageHeader } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDashboardSummary } from "@/lib/dashboard/summary";
import { getDb } from "@/lib/db";
import { MODE_LABEL, type Mode } from "@/lib/profile/labels";

export const metadata: Metadata = { title: "Dashboard" };

// With Cache Components the session is a request-time read, so it streams in behind Suspense
// while the static shell renders immediately.
export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-7 sm:px-8">
      <Suspense fallback={<Skeleton />}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your dashboard" className="animate-pulse">
      <div className="bg-border h-8 w-56 rounded" />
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
      <section className="mx-auto max-w-2xl">
        <PageHeader
          title={`Welcome, ${first}`}
          lead={
            <span className="text-success inline-flex items-center gap-1.5 font-medium">
              <CheckIcon /> NUST email verified. Two quick choices to finish setting up.
            </span>
          }
        />
        <h2 className="mt-8 text-xl font-semibold">Map animation</h2>
        <p className="text-muted mt-1 mb-3 text-sm">
          The campus map behind the pages is animated. Keep it on, or turn it off if you
          prefer a still page.
        </p>
        <MotionChoice />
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
      <PageHeader
        title={`Welcome, ${first}`}
        lead={
          <span className="text-success inline-flex items-center gap-1.5 font-medium">
            <CheckIcon /> NUST email verified
          </span>
        }
      />

      <div className="mt-6 grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-5">
          <AvailabilityToggle initialActive={student.accountStatus === "ACTIVE"} />
        </section>

        <section className="border-border bg-surface border-t-brand flex items-center justify-between gap-4 rounded-md border border-t-4 p-5">
          <div>
            <p className="text-muted text-sm">You are</p>
            <p className="text-brand font-serif text-xl font-semibold">
              {MODE_LABEL[student.mode as Mode]}
            </p>
          </div>
          <Link
            href="/profile#looking-for"
            className="text-brand text-sm font-semibold underline underline-offset-2"
          >
            Change
          </Link>
        </section>
      </div>

      {student.role === "ADMIN" && (
        <p className="mt-4 text-sm">
          <Chip tone="info">Admin</Chip>{" "}
          <Link href="/admin" className="text-brand font-semibold underline">
            Open the admin area
          </Link>
        </p>
      )}
      <div className="mt-4 flex flex-col gap-3 empty:hidden">
        {student.accountStatus !== "ACTIVE" && (
          <Alert tone="warning">
            Your carpool availability is off, so you are hidden from matching and see no
            suggestions. Turn it on above whenever you are ready.
          </Alert>
        )}
        {summary.totals.needsReply > 0 && (
          <Alert tone="info">
            <span className="font-semibold">
              {summary.totals.needsReply} request
              {summary.totals.needsReply === 1 ? "" : "s"} waiting for your reply.
            </span>{" "}
            <Link href="/requests" className="text-brand font-semibold underline">
              Open Requests
            </Link>
          </Alert>
        )}
      </div>

      {summary.sides.map((side) => (
        <DashboardSide key={side.side} summary={side} either={summary.sides.length > 1} />
      ))}
    </>
  );
}
