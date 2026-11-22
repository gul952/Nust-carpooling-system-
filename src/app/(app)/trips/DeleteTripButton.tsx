"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { menuItem } from "@/components/ActionMenu";
import { Button } from "@/components/ui";
import { deleteJson } from "@/lib/api-client";

/**
 * "Delete trip…" inside the trip's menu: a first press asks, a second deletes. If the server refuses
 * (for example the trip still has a confirmed carpool) the reason is shown instead of nothing happening.
 */
export function DeleteTripButton({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await deleteJson(`/api/trips/${tripId}`);
    setBusy(false);
    if (res.ok) {
      router.refresh();
      return;
    }
    setError(res.error.message);
    setConfirming(false);
  }

  if (!confirming) {
    return (
      <>
        <button
          type="button"
          data-keep-open
          className={`${menuItem} text-danger!`}
          onClick={() => {
            setError(null);
            setConfirming(true);
          }}
        >
          Delete trip…
        </button>
        {error && (
          <p role="alert" className="text-danger max-w-64 px-3 pb-2 text-xs">
            {error}
          </p>
        )}
      </>
    );
  }
  return (
    <div className="max-w-64 px-3 py-2 text-sm">
      <p className="font-medium">Delete this trip?</p>
      <p className="text-muted mt-0.5 text-xs">
        Requests still waiting on it are removed too.
      </p>
      <div className="mt-2 flex gap-2">
        <Button variant="danger" data-keep-open onClick={remove} disabled={busy}>
          {busy ? "Deleting…" : "Yes, delete"}
        </Button>
        <Button
          variant="ghost"
          data-keep-open
          onClick={() => setConfirming(false)}
          disabled={busy}
        >
          Keep
        </Button>
      </div>
    </div>
  );
}
