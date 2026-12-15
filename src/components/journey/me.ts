"use client";

import { useEffect, useState } from "react";
import type { JourneyProgress } from "@/lib/journey/steps";

export type Me = { id: string; progress: JourneyProgress };

// The sidebar and the tour both need this on every page. They share one request per page.
let lastKey: string | null = null;
let lastRequest: Promise<Me | null> | null = null;

function loadMe(key: string): Promise<Me | null> {
  if (lastKey === key && lastRequest) return lastRequest;
  lastKey = key;
  lastRequest = fetch("/api/auth/me", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((body: { student?: { id: string }; progress?: JourneyProgress } | null) =>
      body?.student && body.progress
        ? { id: body.student.id, progress: body.progress }
        : null,
    )
    .catch(() => null);
  return lastRequest;
}

/**
 * The signed-in student's id and journey progress, from /api/auth/me. Asked again whenever `key`
 * changes (the current path), so finishing a trip opens Matches straight away.
 * null until known, or when the request fails (then nothing is locked).
 */
export function useMe(key: string): Me | null {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let live = true;
    void loadMe(key).then((value) => {
      if (live && value) setMe(value);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return me;
}
