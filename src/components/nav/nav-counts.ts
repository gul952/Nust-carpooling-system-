"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import type { NavCounts } from "@/lib/nav/counts";

/**
 * One shared copy of the menu's unread numbers for the whole tab. Every component that shows a
 * number reads the same copy, so the server is asked once, not once per badge. It is read again
 * when the student moves to another page, every minute while the tab is visible, and when they
 * come back to the tab.
 */
export const POLL_MS = 60_000;
const MIN_GAP_MS = 3_000;

let counts: NavCounts | null = null;
let lastFetch = 0;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function refreshNavCounts(force = false): Promise<void> {
  if (inFlight) return inFlight;
  if (!force && Date.now() - lastFetch < MIN_GAP_MS) return Promise.resolve();
  lastFetch = Date.now();
  inFlight = fetch("/api/nav/counts", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      if (json?.ok) {
        counts = {
          requests: json.requests,
          matches: json.matches,
          requestsStamp: json.requestsStamp,
        };
        emit();
      }
    })
    .catch(() => undefined)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For tests: forget the shared copy. */
export function resetNavCounts() {
  counts = null;
  lastFetch = 0;
  inFlight = null;
}

/** The latest numbers, or null until the first answer arrives. Keeps them fresh while mounted. */
export function useNavCounts(): NavCounts | null {
  const pathname = usePathname();
  const value = useSyncExternalStore(
    subscribe,
    () => counts,
    () => null,
  );

  useEffect(() => {
    void refreshNavCounts();
  }, [pathname]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void refreshNavCounts();
    };
    const id = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  return value;
}
