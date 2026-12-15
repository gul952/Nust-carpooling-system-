"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMe } from "./me";
import { TOUR_EVENT, tourKey } from "./tour-events";
import { TOUR_STEPS } from "./tour-steps";

type Rect = { top: number; left: number; width: number; height: number };

const PAD = 6;
const GAP = 14;
const CARD_W = 340;

/** The first visible element for a data-tour name (sidebar on desktop, tab bar on phones). */
function findTarget(name: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden")
      return el;
  }
  return null;
}

/** Steps that can be shown on this page: centred ones, and ones whose element is on screen. */
function availableSteps(): number[] {
  return TOUR_STEPS.flatMap((s, i) => (!s.target || findTarget(s.target) ? [i] : []));
}

function hasSeen(id: string): boolean {
  try {
    return localStorage.getItem(tourKey(id)) === "1";
  } catch {
    return true; // No storage (private mode): do not nag on every visit.
  }
}

function markSeen(id: string | undefined): void {
  if (!id) return;
  try {
    localStorage.setItem(tourKey(id), "1");
  } catch {
    // Private mode: it shows again next visit, which is harmless.
  }
}

/**
 * A skippable walkthrough. It starts by itself the first time a student reaches their finished
 * dashboard (remembered per account in this browser), and again whenever "Take the tour" is
 * pressed. It dims the page, cuts a spotlight around one part of it and explains it in a small
 * card with Back, Next and Skip. Escape skips it.
 */
export function Tour() {
  const pathname = usePathname();
  const me = useMe(pathname);
  const [steps, setSteps] = useState<number[] | null>(null);
  const [pos, setPos] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [card, setCard] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const open = steps !== null;
  const stepIndex = steps ? steps[pos] : 0;
  const step = TOUR_STEPS[stepIndex];

  const begin = useCallback(() => {
    returnFocus.current = document.activeElement as HTMLElement | null;
    setSteps(availableSteps());
    setPos(0);
  }, []);

  const close = useCallback(() => {
    markSeen(me?.id);
    setSteps(null);
    setRect(null);
    returnFocus.current?.focus?.();
  }, [me?.id]);

  // "Take the tour" from the sidebar or the Profile page.
  useEffect(() => {
    window.addEventListener(TOUR_EVENT, begin);
    return () => window.removeEventListener(TOUR_EVENT, begin);
  }, [begin]);

  // First visit: wait for the finished dashboard (the setup screen comes first for new students).
  useEffect(() => {
    if (!me || open || pathname !== "/dashboard" || hasSeen(me.id)) return;
    // Visible, not just in the document: streamed content waits in a hidden node before it shows.
    const ready = () => !!findTarget("dashboard-settings");
    const watch = new MutationObserver(() => {
      if (ready()) {
        watch.disconnect();
        begin();
      }
    });
    // Checked on the next frame (the dashboard may already be there), then on every change.
    const frame = requestAnimationFrame(() => {
      if (ready()) begin();
      else watch.observe(document.body, { childList: true, subtree: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [me, open, pathname, begin]);

  // Place the spotlight and the card next to the current step's element.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const el = step.target ? findTarget(step.target) : null;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(CARD_W, vw - 24);
      const h = cardRef.current?.offsetHeight ?? 200;
      if (!el) {
        setRect(null);
        setCard({ top: Math.max(12, (vh - h) / 2), left: (vw - w) / 2 });
        return;
      }
      const r = el.getBoundingClientRect();
      const box = {
        top: r.top - PAD,
        left: r.left - PAD,
        width: r.width + PAD * 2,
        height: r.height + PAD * 2,
      };
      setRect(box);
      const clampTop = (t: number) => Math.min(Math.max(12, t), vh - h - 12);
      const clampLeft = (l: number) => Math.min(Math.max(12, l), vw - w - 12);
      let next: { top: number; left: number };
      if (box.left + box.width + GAP + w <= vw - 12) {
        next = { top: clampTop(box.top), left: box.left + box.width + GAP }; // right
      } else if (box.top + box.height + GAP + h <= vh - 12) {
        next = { top: box.top + box.height + GAP, left: clampLeft(box.left) }; // below
      } else {
        next = { top: clampTop(box.top - GAP - h), left: clampLeft(box.left) }; // above
      }
      setCard(next);
    };
    const el = step.target ? findTarget(step.target) : null;
    el?.scrollIntoView({ block: "nearest" });
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, step]);

  useEffect(() => {
    if (open) primaryRef.current?.focus();
  }, [open, pos]);

  // Escape skips the tour wherever keyboard focus happens to be.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open || !steps) return null;
  const last = pos === steps.length - 1;
  const first = pos === 0;

  return (
    <div
      className="tour"
      onKeyDown={(e) => {
        // Keep keyboard focus inside the card while the tour is open.
        if (e.key === "Tab" && cardRef.current) {
          const items = cardRef.current.querySelectorAll<HTMLElement>("button");
          const a = items[0];
          const b = items[items.length - 1];
          if (e.shiftKey && document.activeElement === a) {
            e.preventDefault();
            b.focus();
          } else if (!e.shiftKey && document.activeElement === b) {
            e.preventDefault();
            a.focus();
          }
        }
      }}
    >
      {rect ? (
        <div
          className="tour-spot"
          aria-hidden
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        />
      ) : (
        <div className="tour-dim" aria-hidden />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className="tour-card"
        style={card ? { top: card.top, left: card.left } : { visibility: "hidden" }}
      >
        <p className="eyebrow">
          {first ? "Quick tour" : `Step ${pos} of ${steps.length - 1}`}
        </p>
        <h2 id="tour-title" className="mt-1 text-xl font-semibold">
          {step.title}
        </h2>
        <p id="tour-body" className="text-muted mt-2 text-sm">
          {step.body}
        </p>
        <div className="mt-4 flex items-center gap-2">
          {!last && (
            <button type="button" className="tour-skip" onClick={close}>
              {first ? "Skip tour" : "Skip"}
            </button>
          )}
          <span className="flex-1" />
          {!first && (
            <button type="button" className="tour-btn" onClick={() => setPos(pos - 1)}>
              Back
            </button>
          )}
          <button
            ref={primaryRef}
            type="button"
            className="tour-btn tour-btn-primary"
            onClick={() => (last ? close() : setPos(pos + 1))}
          >
            {first ? "Start tour" : last ? "Finish" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
