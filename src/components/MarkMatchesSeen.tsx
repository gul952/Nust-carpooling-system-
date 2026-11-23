"use client";

import { useEffect } from "react";

/**
 * Tells the server the student has looked at Matches, so "New" badges clear. It runs when the
 * student leaves the page (or hides the tab), not when it opens, so the badges are still there
 * while they read.
 */
export function MarkMatchesSeen() {
  useEffect(() => {
    const send = () =>
      void fetch("/api/matches/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        keepalive: true,
      }).catch(() => undefined);
    const onHide = () => {
      if (document.visibilityState === "hidden") send();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", send);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", send);
      send();
    };
  }, []);
  return null;
}
