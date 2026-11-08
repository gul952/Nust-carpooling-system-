"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { postJson } from "@/lib/api-client";

const primary =
  "bg-brand text-brand-foreground inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold disabled:opacity-50";
const secondary =
  "border-border inline-flex min-h-11 items-center justify-center rounded-md border px-4 text-sm font-medium disabled:opacity-50";

/** Sends one pairing to both students. The server re-checks that the engine accepts the pair. */
export function SendPairButton({
  providerTripId,
  seekerTripId,
  disabled,
}: {
  providerTripId: string;
  seekerTripId: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (done)
    return <p className="text-success text-sm font-medium">Sent to both students.</p>;
  return (
    <div>
      <button
        type="button"
        className={primary}
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await postJson("/api/admin/matches", {
            providerTripId,
            seekerTripId,
          });
          setBusy(false);
          if (!res.ok) return setError(res.error.message);
          setDone(true);
          router.refresh();
        }}
      >
        {busy ? "Sending…" : "Send request to both"}
      </button>
      {error && (
        <p role="alert" className="text-danger mt-1 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

type Action = "DEACTIVATE" | "REMOVE" | "RESTORE";
const CONFIRM: Record<Action, string> = {
  DEACTIVATE:
    "Deactivate this student? They will stop appearing in matches until they turn availability back on.",
  REMOVE:
    "Remove this student? They are signed out, their trips are paused and all their open and confirmed matches are cancelled. Their record is kept.",
  RESTORE: "Restore this student? Their account comes back as inactive.",
};

/** Deactivate, remove (soft) or restore. Only the actions that make sense for the current status are shown. */
export function AccountActions({
  studentId,
  status,
}: {
  studentId: string;
  status: "ACTIVE" | "INACTIVE" | "REMOVED";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(action: Action) {
    if (!window.confirm(CONFIRM[action])) return;
    setBusy(action);
    setError(null);
    const res = await postJson(`/api/admin/students/${studentId}`, { action });
    setBusy(null);
    if (!res.ok) setError(res.error.message);
    router.refresh();
  }
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {status === "ACTIVE" && (
          <button
            type="button"
            className={secondary}
            disabled={!!busy}
            onClick={() => run("DEACTIVATE")}
          >
            {busy === "DEACTIVATE" ? "Working…" : "Deactivate"}
          </button>
        )}
        {status !== "REMOVED" && (
          <button
            type="button"
            className={secondary}
            disabled={!!busy}
            onClick={() => run("REMOVE")}
          >
            {busy === "REMOVE" ? "Working…" : "Remove profile"}
          </button>
        )}
        {status === "REMOVED" && (
          <button
            type="button"
            className={primary}
            disabled={!!busy}
            onClick={() => run("RESTORE")}
          >
            {busy === "RESTORE" ? "Working…" : "Restore profile"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-danger mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
