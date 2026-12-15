import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AvailabilityToggle } from "@/components/AvailabilityToggle";
import { DashboardSide } from "@/components/DashboardSide";
import { ModePicker } from "@/components/ModePicker";
import { RankingForm } from "@/components/RankingForm";
import { RefreshButton } from "@/components/RefreshButton";
import { MotionChoice } from "@/components/stage/MotionChoice";
import { Tabs } from "@/components/Tabs";
import { Alert, CheckIcon, PageHeader } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDashboardSummary } from "@/lib/dashboard/summary";
import { getDb } from "@/lib/db";
import { isValidRanking } from "@/lib/matching/priorities";
import { MODE_LABEL, type Mode } from "@/lib/profile/labels";
import { getPrefs } from "@/lib/profile/prefs-db";

export const metadata: Metadata = { title: "Dashboard" };

// With Cache Components the session is a request-time read, so it streams in behind Suspense
// while the static shell renders immediately.
export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:px-8">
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
    const prefs = await getPrefs(getDb(), student.id);
    return (
      <section className="mx-auto max-w-2xl">
        <PageHeader
          title={`Welcome, ${first}`}
          lead={
            <span className="text-success inline-flex items-center gap-1.5 font-medium">
              <CheckIcon /> NUST email verified. A few quick choices to finish setting up.
            </span>
          }
        />
        <h2 className="mt-8 text-xl font-semibold">Map animation</h2>
        <p className="text-muted mt-1 mb-3 text-sm">
          The campus map behind the pages is animated. Keep it on, or turn it off if you
          prefer a still page.
        </p>
        <MotionChoice />
        <h2 className="mt-8 text-xl font-semibold">What matters most to you?</h2>
        <p className="text-muted mt-1 mb-3 text-sm">
          Put these in order, most important first. Your match percentages follow your
          order. Not sure? Leave it as it is; you can change it any time from your
          profile.
        </p>
        <RankingForm
          initial={isValidRanking(prefs.priorities) ? prefs.priorities : null}
        />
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
  const either = summary.sides.length > 1;

  return (
    <>
      <PageHeader
        title={`Welcome, ${first}`}
        lead={
          <span className="text-success inline-flex items-center gap-1.5 font-medium">
            <CheckIcon /> NUST email verified
          </span>
        }
        action={<RefreshButton updatedAt={new Date().toISOString()} />}
      />

      {/* One quiet strip for the two settings people change, instead of two big cards. */}
      <section
        aria-label="Your settings"
        data-tour="dashboard-settings"
        className="border-border bg-background/60 mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-md border px-4 py-3"
      >
        <AvailabilityToggle compact initialActive={student.accountStatus === "ACTIVE"} />
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="text-muted">You are</span>
          <span className="text-brand font-serif text-lg font-semibold">
            {MODE_LABEL[student.mode as Mode]}
          </span>
          <Link
            href="/profile#looking-for"
            className="text-brand font-semibold underline underline-offset-2"
          >
            Change
          </Link>
        </p>
        {student.role === "ADMIN" && (
          <Link
            href="/admin"
            className="text-muted hover:text-brand ml-auto text-xs font-semibold underline underline-offset-2"
          >
            Admin area
          </Link>
        )}
      </section>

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
        {summary.hiddenTrips > 0 && (
          <p className="text-muted text-sm">
            {summary.hiddenTrips} trip{summary.hiddenTrips === 1 ? "" : "s"} on the side
            you switched off {summary.hiddenTrips === 1 ? "is" : "are"} kept but hidden.
            Choose &ldquo;Either&rdquo; in your{" "}
            <Link
              href="/profile#looking-for"
              className="text-brand font-semibold underline"
            >
              profile
            </Link>{" "}
            to see {summary.hiddenTrips === 1 ? "it" : "them"} again.
          </p>
        )}
      </div>

      <div className="mt-6">
        {either ? (
          <Tabs
            label="Your dashboard"
            tabs={summary.sides.map((side) => ({
              id: side.side,
              label: side.side === "PROVIDER" ? "As a ride provider" : "As a ride seeker",
              badge: side.needsReply > 0 ? `${side.needsReply} to answer` : undefined,
              content: <DashboardSide summary={side} heading={false} />,
            }))}
          />
        ) : (
          summary.sides.map((side) => (
            <DashboardSide key={side.side} summary={side} heading />
          ))
        )}
      </div>
    </>
  );
}
