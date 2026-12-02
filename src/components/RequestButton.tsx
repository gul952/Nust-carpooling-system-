"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip, buttonClass } from "@/components/ui";
import { postJson } from "@/lib/api-client";

/** "Request match" on an anonymous card. Once a request exists the card points to the Requests page instead. */
export function RequestButton({
  myTripId,
  otherTripId,
  status,
}: {
  myTripId: string;
  otherTripId: string;
  status: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (status || sent)
    return (
      <p className="flex flex-wrap items-center gap-3 text-sm">
        <Chip tone="warning">Request in progress</Chip>
        <Link href="/requests" className="text-brand font-semibold underline">
          Open Requests
        </Link>
      </p>
    );

  async function send() {
    setBusy(true);
    setError(null);
    const res = await postJson("/api/matches/request", { tripId: myTripId, otherTripId });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      router.refresh();
      return;
    }
    setSent(true);
    router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        onClick={send}
        disabled={busy}
        className={buttonClass("primary")}
      >
        {busy ? "Sending…" : "Request match"}
      </button>
      <p className="text-muted mt-1 text-xs">
        Your name and email stay hidden until you both accept.
      </p>
      {error && (
        <p role="alert" className="text-danger mt-1 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
