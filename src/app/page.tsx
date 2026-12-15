import Link from "next/link";
import { Suspense } from "react";
import { PublicHeader } from "@/components/PublicHeader";
import { Sheet } from "@/components/stage/Sheet";
import { buttonClass } from "@/components/ui";
import { getCurrentStudent } from "@/lib/auth/session-cookie";

const STEPS = [
  ["1", "Verify", "Scan your ID card and confirm your NUST email."],
  ["2", "Add a trip", "Days, times, area, vehicle and a private fare range."],
  ["3", "Get matched", "Anonymous cards ranked by how well your trips fit."],
  ["4", "Connect", "Once you both accept, email each other to agree the details."],
];

const TRUST = [
  ["Verified NUST email", "Only current students can join."],
  [
    "Same-gender matching",
    "A rule for who you can be matched with, never part of the score.",
  ],
  ["Private until both accept", "No names, emails or fares appear on a card."],
];

/** Signed-in students get a shortcut; everyone else sees the two entry buttons. */
async function Actions() {
  const student = await getCurrentStudent();
  if (student)
    return (
      <Link href="/dashboard" className={buttonClass("primary", "px-6")}>
        Open your dashboard
      </Link>
    );
  return <SignedOutActions />;
}

function SignedOutActions({ placeholder = false }: { placeholder?: boolean }) {
  // The placeholder keeps the buttons' space while the session is read, without showing a
  // signed-in student the "Get started / Log in" buttons for a moment.
  if (placeholder)
    return (
      <span aria-hidden className="invisible flex gap-3">
        <span className={buttonClass("primary", "px-6")}>Get started</span>
        <span className={buttonClass("secondary", "px-6")}>Log in</span>
      </span>
    );
  return (
    <>
      <Link href="/register" className={buttonClass("primary", "px-6")}>
        Get started
      </Link>
      <Link href="/login" className={buttonClass("secondary", "px-6")}>
        Log in
      </Link>
    </>
  );
}

export default function Home() {
  return (
    <>
      <PublicHeader />
      <Sheet>
        <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:px-8 md:py-10">
          <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
            <div>
              <p className="eyebrow">NUST-exclusive · verified by university email</p>
              <h1 className="mt-2 text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl">
                Find students travelling your way
              </h1>
              <p className="text-muted mt-4 max-w-lg text-base">
                Offer a ride, find a ride, or do either, for a regular weekly commute or a
                one-time event. Matches stay anonymous until you both agree.
              </p>
              <div className="mt-6 flex min-h-11 flex-wrap gap-3">
                <Suspense fallback={<SignedOutActions placeholder />}>
                  <Actions />
                </Suspense>
              </div>
              <p className="text-muted mt-3 text-xs">NUST email required.</p>
            </div>

            <div id="how-it-works" className="scroll-mt-24">
              <h2 className="sr-only">How it works</h2>
              <ol className="grid gap-3 sm:grid-cols-2">
                {STEPS.map(([n, head, body]) => (
                  <li
                    key={n}
                    className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-4"
                  >
                    <h3 className="text-lg font-semibold">
                      {n} {head}
                    </h3>
                    <p className="text-muted mt-1 text-sm">{body}</p>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-sm">
                <Link
                  href="/how-it-works"
                  className="text-brand font-semibold underline underline-offset-2"
                >
                  See the full step-by-step guide with pictures
                </Link>
              </p>
            </div>
          </section>

          <section
            aria-label="What makes it safe"
            className="mt-10 grid gap-3 md:grid-cols-3"
          >
            {TRUST.map(([head, body]) => (
              <div
                key={head}
                className="bg-tint border-brand rounded-sm border-l-4 px-4 py-3 text-sm"
              >
                <span className="font-semibold">{head}</span>
                <br />
                {body}
              </div>
            ))}
          </section>
        </main>
      </Sheet>
    </>
  );
}
