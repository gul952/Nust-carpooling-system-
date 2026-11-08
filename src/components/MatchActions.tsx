"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { postJson } from "@/lib/api-client";

type Action = "ACCEPT" | "DECLINE" | "CONFIRM" | "CANCEL";

const LABEL: Record<Action, string> = {
  ACCEPT: "Accept",
  DECLINE: "Decline",
  CONFIRM: "Confirm carpool",
  CANCEL: "Cancel",
};
const CANCEL_LABEL = { open: "Withdraw request", matched: "Cancel match" } as const;

const primary =
  "bg-brand text-brand-foreground inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold disabled:opacity-50";
const secondary =
  "border-border inline-flex min-h-11 items-center justify-center rounded-md border px-4 text-sm font-medium disabled:opacity-50";

/** Buttons for one request. The server decides what is allowed; these only show what it said is possible. */
export function MatchActions({
  matchId,
  actions,
  cancelKind,
}: {
  matchId: string;
  actions: { accept: boolean; decline: boolean; cancel: boolean; confirm: boolean };
  cancelKind: keyof typeof CANCEL_LABEL;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: Action) {
    if (
      action === "CANCEL" &&
      cancelKind === "matched" &&
      !window.confirm("Cancel this match? The other student will be told.")
    )
      return;
    setBusy(action);
    setError(null);
    const res = await postJson(`/api/matches/${matchId}`, { action });
    setBusy(null);
    if (!res.ok) {
      setError(res.error.message);
      router.refresh();
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {actions.accept && (
          <button
            type="button"
            className={primary}
            disabled={!!busy}
            onClick={() => run("ACCEPT")}
          >
            {busy === "ACCEPT" ? "Accepting…" : LABEL.ACCEPT}
          </button>
        )}
        {actions.confirm && (
          <button
            type="button"
            className={primary}
            disabled={!!busy}
            onClick={() => run("CONFIRM")}
          >
            {busy === "CONFIRM" ? "Confirming…" : LABEL.CONFIRM}
          </button>
        )}
        {actions.decline && (
          <button
            type="button"
            className={secondary}
            disabled={!!busy}
            onClick={() => run("DECLINE")}
          >
            {busy === "DECLINE" ? "Declining…" : LABEL.DECLINE}
          </button>
        )}
        {actions.cancel && (
          <button
            type="button"
            className={secondary}
            disabled={!!busy}
            onClick={() => run("CANCEL")}
          >
            {busy === "CANCEL" ? "Cancelling…" : CANCEL_LABEL[cancelKind]}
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
