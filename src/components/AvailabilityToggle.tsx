"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui";
import { postJson } from "@/lib/api-client";

/** Account-level carpool availability. Inactive hides you from new matches; nothing is deleted. */
export function AvailabilityToggle({ initialActive }: { initialActive: boolean }) {
  const router = useRouter();
  const [active, setActive] = useState(initialActive);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    const next = !active;
    setActive(next); // optimistic
    setBusy(true);
    setError(null);
    const res = await postJson("/api/profile/availability", {
      status: next ? "ACTIVE" : "INACTIVE",
    });
    setBusy(false);
    if (res.ok) router.refresh();
    else {
      setActive(!next);
      setError(res.error.message);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-medium" id="availability-label">
            Carpool availability: {active ? "Active" : "Inactive"}
          </p>
          <p className="text-muted text-sm">
            {active
              ? "You can appear in new match suggestions."
              : "You are hidden from new matches. Your account and trips are kept."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={active}
          aria-labelledby="availability-label"
          disabled={busy}
          onClick={toggle}
          className={`focus-visible:outline-brand relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${
            active ? "bg-success" : "bg-muted/50"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white transition-transform ${
              active ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
