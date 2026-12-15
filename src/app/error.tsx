"use client";

import Link from "next/link";
import { AccountLinksClient } from "@/components/AccountLinksClient";
import { PublicHeaderFrame } from "@/components/PublicHeaderFrame";
import { Sheet } from "@/components/stage/Sheet";
import { buttonClass } from "@/components/ui";

/** Shown when a page fails unexpectedly. The student can retry without losing their place. */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <PublicHeaderFrame>
        <AccountLinksClient />
      </PublicHeaderFrame>
      <Sheet>
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <h1 className="text-3xl font-semibold tracking-tight">Something went wrong</h1>
          <p className="text-muted">
            This page could not be loaded. Try again, and if it keeps happening, come back
            a little later.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={reset}
              className={buttonClass("primary", "px-5")}
            >
              Try again
            </button>
            <Link href="/" className={buttonClass("secondary", "px-5")}>
              Home
            </Link>
          </div>
        </main>
      </Sheet>
    </>
  );
}
