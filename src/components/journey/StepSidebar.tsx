"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavBadge } from "@/components/nav/NavBadge";
import { STOPS, stopForPath } from "@/components/stage/route";
import { stepLocks } from "@/lib/journey/steps";
import { useMe } from "./me";
import { startTour } from "./tour-events";

const HINTS = [
  "About the service",
  "Your profile and settings",
  "Your overview",
  "When and where you travel",
  "Students going your way",
  "Sent and received",
];

/**
 * The signed-in menu on tablets and desktops: the six steps of the journey down the left side,
 * the same stops the car visits on the map. The step you are on is highlighted, steps before it
 * are ticked, and steps you cannot use yet are greyed out with what to do first. Phones use the
 * bottom tab bar instead.
 */
export function StepSidebar() {
  const pathname = usePathname();
  const current = stopForPath(pathname);
  const me = useMe(pathname);
  const locks = stepLocks(me?.progress ?? null);

  return (
    <nav aria-label="Main" className="stepbar" data-tour="steps">
      <p className="stepbar-title">Your journey</p>
      <ol className="stepbar-list">
        {STOPS.map((s, i) => {
          const lock = locks[i];
          const isCurrent = current === i;
          const done = current !== null && i < current && lock.open;
          const body = (
            <>
              <i aria-hidden>{done ? "✓" : i + 1}</i>
              <span className="stepbar-text">
                <span className="stepbar-label">
                  {s.label}
                  {(s.key === "matches" || s.key === "requests") && (
                    <NavBadge kind={s.key} className="ml-1.5 align-[1px]" />
                  )}
                </span>
                <span className="stepbar-hint">{lock.open ? HINTS[i] : lock.reason}</span>
              </span>
              {!lock.open && (
                <svg
                  className="stepbar-lock"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  aria-hidden
                >
                  <rect
                    x="5"
                    y="11"
                    width="14"
                    height="10"
                    rx="1.5"
                    fill="currentColor"
                  />
                  <path
                    d="M8 11V8a4 4 0 0 1 8 0v3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </svg>
              )}
            </>
          );
          return (
            <li key={s.key} data-tour={`step-${s.key}`}>
              {lock.open || isCurrent ? (
                <Link
                  href={s.href}
                  className="stepbar-step"
                  data-done={done ? "1" : undefined}
                  aria-current={isCurrent ? "page" : undefined}
                >
                  {body}
                </Link>
              ) : (
                <span
                  className="stepbar-step"
                  data-locked="1"
                  aria-disabled="true"
                  title={lock.reason}
                >
                  {body}
                  <span className="sr-only"> (locked: {lock.reason})</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <button type="button" className="stepbar-tour" onClick={startTour}>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        Take the tour
      </button>
    </nav>
  );
}
