"use client";

/** The event that (re)starts the guided tour, from the sidebar or the Profile page. */
export const TOUR_EVENT = "nc-tour-start";

/** localStorage key that records that this account has finished or skipped the tour. */
export const tourKey = (studentId: string) => `nc-tour-done:${studentId}`;

export function startTour(): void {
  window.dispatchEvent(new Event(TOUR_EVENT));
}
