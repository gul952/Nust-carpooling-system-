import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MatchCard } from "@/components/MatchCard";
import { RequestButton } from "@/components/RequestButton";
import { Tabs } from "@/components/Tabs";
import { EmptyState, PageHeader, buttonClass } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import type { AnonymousCard } from "@/lib/matching/cards";
import { findMatchFeed } from "@/lib/matching/service";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";
import { listTrips } from "@/lib/trips/service";

export const metadata: Metadata = { title: "Matches" };

const textLink = "text-brand font-semibold underline underline-offset-2 hover:text-night";

export default function MatchesPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-7 sm:px-8">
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
  const trips = (await listTrips(db, student.id)).filter((t) => t.status === "ACTIVE");
  const feeds = await Promise.all(trips.map((t) => findMatchFeed(db, student.id, t.id)));

  if (trips.length === 0) {
    return (
      <>
        <PageHeader title="Your matches" />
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

  const bothSides = new Set(trips.map((t) => t.role)).size > 1;
  const sections = trips.map((t, i) => ({ trip: t, feed: feeds[i] }));
  const roleOrder = ["OFFER", "FIND"] as const;

  return (
    <>
      <PageHeader
        title="Your matches"
        lead="Other students appear anonymously. Names and emails are revealed only after you both accept a match."
      />

      {roleOrder.map((role) => {
        const group = sections.filter((s) => s.trip.role === role);
        if (group.length === 0) return null;
        return (
          <div key={role} className="mt-8">
            {bothSides && (
              <h2 className="border-border mb-4 border-b pb-2 text-2xl font-semibold">
                {role === "OFFER" ? "As a ride provider" : "As a ride seeker"}
              </h2>
            )}
            {group.map(({ trip, feed }) => (
              <section
                key={trip.id}
                aria-labelledby={`trip-${trip.id}`}
                className="mb-12"
              >
                <h3 id={`trip-${trip.id}`} className="text-xl font-semibold">
                  {trip.tripType === "ONE_TIME" ? trip.eventName : "Regular commute"} ·{" "}
                  {DIRECTION_LABEL[trip.direction]}
                </h3>
                <p className="text-muted mb-4 text-sm">
                  {role === "OFFER"
                    ? "Students who could ride with you"
                    : "Drivers who could take you"}
                  {feed.total > 0 && ` · ${feed.total} found`}
                </p>

                {feed.total === 0 ? (
                  <EmptyState title="No matches yet.">
                    New students are matched as they activate trips. You can find more
                    matches by being more flexible with your times or distance.{" "}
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
            ))}
          </div>
        );
      })}
    </>
  );
}

function CardList({ cards, tripId }: { cards: AnonymousCard[]; tripId: string }) {
  return (
    <ul className="flex flex-col gap-4">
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
