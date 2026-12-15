"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { refreshNavCounts } from "@/components/nav/nav-counts";
import { buttonClass } from "@/components/ui";
import { postJson } from "@/lib/api-client";

type Action = "ACCEPT" | "DECLINE" | "CONFIRM" | "CANCEL";

const LABEL: Record<Action, string> = {
  ACCEPT: "Accept",
  DECLINE: "Decline",
  CONFIRM: "Confirm carpool",
  CANCEL: "Cancel",
};
const CANCEL_LABEL = { open: "Withdraw request", matched: "Cancel match" } as const;

/** How long a Decline or Withdraw waits before it is sent, so a mis-tap can be undone. */
export const UNDO_MS = 5000;

const primary = buttonClass("primary");
const secondary = buttonClass("secondary");
const danger = buttonClass("danger");

/**
 * Buttons for one request. The server decides what is allowed; these only show what it said is
 * possible. Decline and Withdraw wait a few seconds with an Undo button before they are sent; if
 * the student leaves the page meanwhile, the action is sent straight away so it is never lost.
 * Cancelling a confirmed carpool asks first instead, because the other student is told.
 */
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
  const [queued, setQueued] = useState<Action | null>(null);
  const timer = useRef<number | null>(null);
  const queuedRef = useRef<Action | null>(null);

  // Leaving the page (or closing the tab) with an action still waiting: send it now.
  useEffect(() => {
    const flush = () => {
      const action = queuedRef.current;
      if (!action) return;
      queuedRef.current = null;
      if (timer.current) window.clearTimeout(timer.current);
      void fetch(`/api/matches/${matchId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
        keepalive: true,
      }).catch(() => undefined);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [matchId]);

  function later(action: Action) {
    setError(null);
    setQueued(action);
    queuedRef.current = action;
    timer.current = window.setTimeout(() => {
      if (queuedRef.current !== action) return;
      queuedRef.current = null;
      void run(action);
    }, UNDO_MS);
  }

  function undo() {
    if (timer.current) window.clearTimeout(timer.current);
    queuedRef.current = null;
    setQueued(null);
  }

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
    setQueued(null);
    void refreshNavCounts(true);
    if (!res.ok) {
      setError(res.error.message);
      router.refresh();
      return;
    }
    router.refresh();
  }

  if (queued)
    return (
      <div
        role="status"
        className="bg-night flex flex-wrap items-center gap-3 rounded-md px-3 py-2 text-sm text-white"
      >
        <span>
          {busy
            ? queued === "DECLINE"
              ? "Declining…"
              : "Withdrawing…"
            : queued === "DECLINE"
              ? "Request declined."
              : "Request withdrawn."}
        </span>
        {!busy && (
          <button
            type="button"
            onClick={undo}
            className="text-accent font-semibold underline underline-offset-2"
          >
            Undo
          </button>
        )}
      </div>
    );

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
            className={danger}
            disabled={!!busy}
            onClick={() => later("DECLINE")}
          >
            {busy === "DECLINE" ? "Declining…" : LABEL.DECLINE}
          </button>
        )}
        {actions.cancel && (
          <button
            type="button"
            className={secondary}
            disabled={!!busy}
            onClick={() => (cancelKind === "open" ? later("CANCEL") : run("CANCEL"))}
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
