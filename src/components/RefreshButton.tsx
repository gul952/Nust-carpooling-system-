"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore, useTransition } from "react";

const subscribe = () => () => {};

/**
 * "Updated 14:32 · Refresh". A page shows what was true when the server built it; this re-reads the
 * data without reloading the screen. It also refreshes by itself when the student comes back to the
 * tab after being away for more than half a minute. `updatedAt` is the moment the server built the
 * page, so the time shown is the age of the data, not of the browser tab.
 */
export function RefreshButton({ updatedAt }: { updatedAt: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const hiddenAt = useRef<number | null>(null);
  // The time is written in the reader's own time zone, which only the browser knows. On the server
  // (and while hydrating) this is false, so the two never disagree about the text.
  const inBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
      } else if (hiddenAt.current && Date.now() - hiddenAt.current > 30_000) {
        hiddenAt.current = null;
        start(() => router.refresh());
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  const time = inBrowser
    ? new Date(updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "";

  return (
    <div className="text-muted flex items-center gap-2 text-xs">
      <span role="status" aria-live="polite">
        {pending ? "Updating…" : time && `Updated ${time}`}
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => router.refresh())}
        className="border-brand text-brand hover:bg-tint focus-visible:outline-brand inline-flex min-h-9 items-center gap-1.5 rounded-md border bg-white px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
      >
        <svg
          aria-hidden
          width="14"
          height="14"
          viewBox="0 0 16 16"
          className={pending ? "animate-spin" : ""}
        >
          <path
            d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Refresh
      </button>
    </div>
  );
}
