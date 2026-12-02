"use client";

import { usePathname } from "next/navigation";
import { STOPS, stopForPath } from "./route";
import { setStage } from "./state";

export function SheetBar() {
  const stop = stopForPath(usePathname());
  return (
    <section className="sheet-bar" aria-label="Map">
      <span className="sheet-tag">
        {stop === null
          ? "NUST Carpool"
          : `Stop ${stop + 1} of ${STOPS.length} · ${STOPS[stop].label}`}
      </span>
      <button
        type="button"
        className="border-brand text-brand hover:bg-tint inline-flex min-h-8 items-center rounded-md border bg-white px-3 text-xs font-semibold"
        onClick={() => setStage({ peek: true })}
      >
        View map
      </button>
    </section>
  );
}
