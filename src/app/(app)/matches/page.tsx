import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MatchCard } from "@/components/MatchCard";
import { MarkMatchesSeen } from "@/components/MarkMatchesSeen";
import { RefreshButton } from "@/components/RefreshButton";
import { RequestButton } from "@/components/RequestButton";
import { Tabs } from "@/components/Tabs";
import { TripSwitcher } from "@/components/TripSwitcher";
import { EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import type { AnonymousCard } from "@/lib/matching/cards";
import { findMatchFeed } from "@/lib/matching/service";
import { modeAllows } from "@/lib/profile/mode";
import { tripLabel, tripNumbers } from "@/lib/trips/label";
import { listTrips } from "@/lib/trips/service";

export const metadata: Metadata = { title: "Matches" };

const textLink = "text-brand font-semibold underline underline-offset-2 hover:text-night";

export default function MatchesPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:px-8">
      <Suspense
        fallback={
          <div
            aria-busy="true"
            aria-label="Loading your matches"
            className="bg-border/60 h-64 animate-pulse rounded-md"
          />
        }
      >
        <MatchesContent />
      </Suspense>
    </main>
  );
}

async function MatchesContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");
  if (!student.mode) redirect("/dashboard");

  const db = getDb();
  // Only the sides the profile allows: a closed side keeps its trips but is not matched or shown.
  const allTrips = await listTrips(db, student.id);
  const numbers = tripNumbers(allTrips);
  const trips = allTrips.filter(
    (t) => t.status === "ACTIVE" && modeAllows(student.mode, t.role),
  );
  const feeds = await Promise.all(trips.map((t) => findMatchFeed(db, student.id, t.id)));
  const updatedAt = new Date().toISOString();

  if (trips.length === 0) {
    return (
      <>
        <PageHeader
          title="Your matches"
          action={<RefreshButton updatedAt={updatedAt} />}
        />
        <div className="mt-8">
          <EmptyState
            title="Activate a trip to see matches."
            action={
              <Link href="/trips" className={buttonClass("primary")}>
                Go to my trips
              </Link>
            }
          >
            Matches are built from your active trips. Finish a trip&apos;s steps and
            activate it.
          </EmptyState>
        </div>
      </>
    );
  }

  const sections = trips.map((t, i) => ({ trip: t, feed: feeds[i] }));
  const sides = (["OFFER", "FIND"] as const)
    .map((role) => ({ role, group: sections.filter((s) => s.trip.role === role) }))
    .filter((s) => s.group.length > 0);

  const sideContent = (role: "OFFER" | "FIND", group: typeof sections) => (
    <TripSwitcher
      label={role === "OFFER" ? "Matches for my ride:" : "Matches for my request:"}
      items={group.map(({ trip, feed }) => ({
        id: trip.id,
        label: `${tripLabel(trip, numbers.get(trip.id))}${feed.total > 0 ? ` · ${feed.total} found` : ""}`,
        content: <TripMatches trip={trip} feed={feed} role={role} />,
      }))}
    />
  );

  return (
    <>
      <MarkMatchesSeen />
      <PageHeader
        title="Your matches"
        lead="Other students appear anonymously. Names and emails are revealed only after you both accept a match."
        action={<RefreshButton updatedAt={updatedAt} />}
      />

      <div className="mt-6">
        {sides.length > 1 ? (
          <Tabs
            label="Matches by side"
            tabs={sides.map(({ role, group }) => ({
              id: role,
              label: role === "OFFER" ? "As a ride provider" : "As a ride seeker",
              content: sideContent(role, group),
            }))}
          />
        ) : (
          sideContent(sides[0].role, sides[0].group)
        )}
      </div>
    </>
  );
}

type Section = {
  trip: Awaited<ReturnType<typeof listTrips>>[number];
  feed: Awaited<ReturnType<typeof findMatchFeed>>;
  role: "OFFER" | "FIND";
};

function TripMatches({ trip, feed, role }: Section) {
  return (
    <section
      aria-label={
        trip.tripType === "ONE_TIME" ? (trip.eventName ?? "Event") : "Regular commute"
      }
    >
      <p className="text-muted mb-4 text-sm">
        {role === "OFFER"
          ? "Students who could ride with you"
          : "Drivers who could take you"}
      </p>

      {feed.total === 0 ? (
        <EmptyState title="No matches yet.">
          New students are matched as they activate trips. You can find more matches by
          being more flexible with your times or distance.{" "}
          <Link href={`/trips/${trip.id}/edit`} className={textLink}>
            Edit this trip
          </Link>
        </EmptyState>
      ) : feed.suggested.length > 0 && feed.others.length > 0 ? (
        <Tabs
          label={`Matches for ${trip.tripType === "ONE_TIME" ? trip.eventName : "regular commute"}`}
          tabs={[
            {
              id: "suggested",
              label: "Suggested for you",
              count: feed.suggested.length,
              content: <CardList cards={feed.suggested} tripId={feed.tripId} />,
            },
            {
              id: "others",
              label: "Other students who could work",
              count: feed.others.length,
              content: <CardList cards={feed.others} tripId={feed.tripId} />,
            },
          ]}
        />
      ) : (
        <CardList
          cards={feed.suggested.length > 0 ? feed.suggested : feed.others}
          tripId={feed.tripId}
        />
      )}
    </section>
  );
}

function CardList({ cards, tripId }: { cards: AnonymousCard[]; tripId: string }) {
  return (
    <ul className="grid items-start gap-4 xl:grid-cols-2">
      {cards.map((c) => (
        <li key={c.tripId}>
          <MatchCard
            card={c}
            footer={
              <RequestButton myTripId={tripId} otherTripId={c.tripId} status={c.status} />
            }
          />
        </li>
      ))}
    </ul>
  );
}
