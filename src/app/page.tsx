import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@/config/app";
import { getCurrentStudent } from "@/lib/auth/session-cookie";

const linkBase =
  "inline-flex min-h-11 items-center justify-center rounded-md px-5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const POINTS = [
  "NUST students only: every account is checked against a NUST ID and a verified NUST email.",
  "Offer a ride, find a ride, or do either, for a regular weekly commute or a one-time event.",
  "Flexible matching: you choose how far you will go and how much your timing can move.",
  "Anonymous until you both accept: names and emails stay hidden until a request is accepted.",
  "Only students of the same gender are ever matched.",
];

/** Signed-in students get a shortcut; everyone else sees the two entry buttons. */
async function Actions() {
  const student = await getCurrentStudent();
  if (student)
    return (
      <Link
        href="/dashboard"
        className={`${linkBase} bg-brand text-brand-foreground hover:opacity-90`}
      >
        Open your dashboard
      </Link>
    );
  return (
    <>
      <Link
        href="/register"
        className={`${linkBase} bg-brand text-brand-foreground hover:opacity-90`}
      >
        Get started
      </Link>
      <Link
        href="/login"
        className={`${linkBase} border-border bg-surface hover:bg-background border`}
      >
        Log in
      </Link>
    </>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-6 py-12 text-center">
      <h1 className="text-brand text-4xl font-bold tracking-tight">{APP_NAME}</h1>
      <p className="text-lg">Find students travelling your way.</p>
      <p className="text-muted">
        Share your commute. Find compatible rides within the NUST community.
      </p>
      <div className="flex min-h-11 gap-3">
        <Suspense
          fallback={
            <Link
              href="/register"
              className={`${linkBase} bg-brand text-brand-foreground hover:opacity-90`}
            >
              Get started
            </Link>
          }
        >
          <Actions />
        </Suspense>
      </div>
      <ul className="text-muted mt-4 flex flex-col gap-2 text-left text-sm">
        {POINTS.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </main>
  );
}
