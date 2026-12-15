"use client";

import { useNavCounts } from "./nav-counts";

const WORDS = {
  requests: (n: number) => `${n} waiting for your reply`,
  matches: (n: number) => `${n} new`,
} as const;

/**
 * A small count next to a menu item: requests waiting for an answer, or new matches. Shows nothing
 * while the number is zero or not known yet. Screen readers hear it as part of the link's name.
 */
export function NavBadge({
  kind,
  className = "",
}: {
  kind: "requests" | "matches";
  className?: string;
}) {
  const counts = useNavCounts();
  const n = counts?.[kind] ?? 0;
  if (n <= 0) return null;
  return (
    <span
      data-testid={`nav-badge-${kind}`}
      className={`bg-danger inline-grid min-w-[1.15rem] place-items-center rounded-full px-1 text-[10px] leading-[1.15rem] font-bold text-white ${className}`}
    >
      <span aria-hidden>{n > 9 ? "9+" : n}</span>
      <span className="sr-only">, {WORDS[kind](n)}</span>
    </span>
  );
}
