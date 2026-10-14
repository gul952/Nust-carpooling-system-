"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { postJson } from "@/lib/api-client";

/** Activate a complete draft, pause a live trip, or resume a paused one. */
export function TripStatusButton({
  tripId,
  status,
}: {
  tripId: string;
  status: "DRAFT" | "ACTIVE" | "INACTIVE";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const target = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  const label =
    status === "DRAFT" ? "Activate trip" : status === "ACTIVE" ? "Pause" : "Resume";

  async function go() {
    setBusy(true);
    setError(null);
    const res = await postJson(`/api/trips/${tripId}/status`, { status: target });
    setBusy(false);
    if (res.ok) router.refresh();
    else setError(res.error.message);
  }

  return (
    <span className="flex flex-col gap-2">
      <Button
        variant={status === "DRAFT" ? "primary" : "secondary"}
        onClick={go}
        disabled={busy}
      >
        {busy ? "Please wait…" : label}
      </Button>
      {error && <Alert>{error}</Alert>}
    </span>
  );
}
