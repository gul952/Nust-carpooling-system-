import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MatchCard } from "@/components/MatchCard";
import { RequestButton } from "@/components/RequestButton";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { findMatchFeed } from "@/lib/matching/service";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";
import { listTrips } from "@/lib/trips/service";

export const metadata: Metadata = { title: "Matches" };

const linkBtn =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const textLink =
  "text-sm font-medium text-brand underline focus-visible:outline-2 focus-visible:outline-brand";

export default function MatchesPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <Suspense
        fallback={
          <div aria-busy="true" className="bg-border/60 h-64 animate-pulse rounded-md" />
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
        <h1 className="text-2xl font-bold tracking-tight">Your matches</h1>
        <div className="border-border mt-8 rounded-md border border-dashed p-8 text-center">
          <p className="font-medium">Activate a trip to see matches.</p>
          <p className="text-muted mt-1 mb-4 text-sm">
            Matches are built from your active trips. Finish a trip&apos;s steps and
            activate it.
          </p>
          <Link href="/trips" className={linkBtn}>
            Go to my trips
          </Link>
        </div>
      </>
    );
  }

  const bothSides = new Set(trips.map((t) => t.role)).size > 1;
  const sections = trips.map((t, i) => ({ trip: t, feed: feeds[i] }));
  const roleOrder = ["OFFER", "FIND"] as const;

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Your matches</h1>
      <p className="text-muted mt-1 text-sm">
        Other students appear anonymously. Names and emails are revealed only after you
        both accept a match.
      </p>

      {roleOrder.map((role) => {
        const group = sections.filter((s) => s.trip.role === role);
        if (group.length === 0) return null;
        return (
          <div key={role} className="mt-10">
            {bothSides && (
              <h2 className="border-border mb-4 border-b pb-2 text-xl font-semibold">
                {role === "OFFER" ? "As a ride provider" : "As a ride seeker"}
              </h2>
            )}
            {group.map(({ trip, feed }) => (
              <section
                key={trip.id}
                aria-labelledby={`trip-${trip.id}`}
                className="mb-12"
              >
                <h3 id={`trip-${trip.id}`} className="text-lg font-semibold">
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
                  <div className="border-border rounded-md border border-dashed p-5 text-sm">
                    <p className="font-medium">No matches yet.</p>
                    <p className="text-muted mt-1">
                      New students are matched as they activate trips. You can find more
                      matches by being more flexible with your times or distance.{" "}
                      <Link href={`/trips/${trip.id}/edit`} className={textLink}>
                        Edit this trip
                      </Link>
                    </p>
                  </div>
                ) : (
                  <>
                    {feed.suggested.length > 0 && (
                      <>
                        <h4 className="mb-3 font-medium">Suggested for you</h4>
                        <ul className="mb-8 flex flex-col gap-4">
                          {feed.suggested.map((c) => (
                            <li key={c.tripId}>
                              <MatchCard
                                card={c}
                                footer={
                                  <RequestButton
                                    myTripId={feed.tripId}
                                    otherTripId={c.tripId}
                                    status={c.status}
                                  />
                                }
                              />
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {feed.others.length > 0 && (
                      <>
                        <h4 className="mb-3 font-medium">
                          {feed.suggested.length > 0
                            ? "Other students who could work"
                            : "Students who could work"}
                        </h4>
                        <ul className="flex flex-col gap-4">
                          {feed.others.map((c) => (
                            <li key={c.tripId}>
                              <MatchCard
                                card={c}
                                footer={
                                  <RequestButton
                                    myTripId={feed.tripId}
                                    otherTripId={c.tripId}
                                    status={c.status}
                                  />
                                }
                              />
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                )}
              </section>
            ))}
          </div>
        );
      })}
    </>
  );
}
