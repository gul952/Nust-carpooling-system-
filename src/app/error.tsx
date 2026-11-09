"use client";

import Link from "next/link";

/** Shown when a page fails unexpectedly. The student can retry without losing their place. */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold tracking-tight">Something went wrong</h1>
      <p className="text-muted">
        This page could not be loaded. Try again, and if it keeps happening, come back a
        little later.
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="bg-brand text-brand-foreground inline-flex min-h-11 items-center rounded-md px-5 text-sm font-semibold"
        >
          Try again
        </button>
        <Link
          href="/"
          className="border-border inline-flex min-h-11 items-center rounded-md border px-5 text-sm font-medium"
        >
          Home
        </Link>
      </div>
    </main>
  );
}
