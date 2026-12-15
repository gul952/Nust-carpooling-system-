"use client";

import { buttonClass } from "@/components/ui";
import { startTour } from "./tour-events";

/** "Show the tour again" on the Profile page. */
export function TourButton() {
  return (
    <button type="button" className={buttonClass("secondary")} onClick={startTour}>
      Show the tour again
    </button>
  );
}
