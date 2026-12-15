"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { refreshNavCounts, useNavCounts } from "./nav-counts";

/**
 * Keeps an open Requests or Matches page current without the student pressing Refresh. The menu's
 * numbers are checked about once a minute; when they show something newer than what this page was
 * built with, a quiet banner offers to show it. The page itself never jumps under the reader.
 *
 * `since` is what the server saw when it built the page: the requests stamp (Requests) or the
 * number of "New" matches (Matches). The student's own presses rebuild the page, which moves
 * `since` forward too, so their own actions never trigger the banner.
 */
export function LiveUpdates({
  watch,
  since,
}: {
  watch: "requests" | "matches";
  since: string;
}) {
  const router = useRouter();
  const counts = useNavCounts();
  const [pending, start] = useTransition();
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  // The page was rebuilt: read the numbers again so they are compared with the new page.
  useEffect(() => {
    void refreshNavCounts(true);
  }, [since]);

  const now =
    counts === null
      ? null
      : watch === "requests"
        ? counts.requestsStamp
        : String(counts.matches);
  const newer = now !== null && Number(now) > Number(since) && now !== dismissedAt;
  if (!newer) return null;

  return (
    <div
      role="status"
      data-testid="live-update"
      className="border-brand bg-tint text-brand mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-sm font-medium"
    >
      <span>
        {watch === "matches"
          ? "New matches have appeared."
          : "Your requests have changed since you opened this page."}
      </span>
      <button
        type="button"
        disabled={pending}
        className="text-brand font-semibold underline underline-offset-2 disabled:opacity-60"
        onClick={() =>
          start(() => {
            setDismissedAt(now);
            router.refresh();
          })
        }
      >
        {pending ? "Updating…" : "Show it"}
      </button>
    </div>
  );
}
