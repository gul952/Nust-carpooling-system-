"use client";

import { useState } from "react";
import { MatchCard } from "@/components/MatchCard";
import { RequestButton } from "@/components/RequestButton";
import { Select } from "@/components/ui";
import type { AnonymousCard } from "@/lib/matching/cards";
import {
  DEFAULT_VIEW,
  applyFeedView,
  feedControls,
  type FeedView,
} from "@/lib/matching/feed-view";

/** The cards for one trip, with sort and filter controls once there are enough to need them. */
export function MatchList({ cards, tripId }: { cards: AnonymousCard[]; tripId: string }) {
  const [view, setView] = useState<FeedView>(DEFAULT_VIEW);
  const controls = feedControls(cards);
  const shown = applyFeedView(cards, view);
  const set = <K extends keyof FeedView>(key: K, value: FeedView[K]) =>
    setView((v) => ({ ...v, [key]: value }));
  const id = `feed-${tripId}`;

  return (
    <>
      {controls.show && (
        <div
          role="group"
          aria-label="Sort and filter matches"
          className="border-border bg-background/60 mb-4 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-md border px-4 py-3 text-sm"
        >
          <label className="flex flex-col gap-1">
            <span className="text-muted text-xs font-medium">Sort by</span>
            <Select
              id={`${id}-sort`}
              value={view.sort}
              onChange={(e) => set("sort", e.target.value as FeedView["sort"])}
              className="w-auto pr-8"
            >
              <option value="best">Best match</option>
              {controls.newOnes && <option value="new">New first</option>}
              <option value="days">Most days in common</option>
            </Select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted text-xs font-medium">Show</span>
            <Select
              id={`${id}-strength`}
              value={view.strength}
              onChange={(e) => set("strength", e.target.value as FeedView["strength"])}
              className="w-auto pr-8"
            >
              <option value="all">All matches</option>
              <option value="good">Good or strong</option>
              <option value="strong">Strong only</option>
            </Select>
          </label>
          {controls.vehicle && (
            <label className="flex flex-col gap-1">
              <span className="text-muted text-xs font-medium">Vehicle</span>
              <Select
                id={`${id}-vehicle`}
                value={view.vehicle}
                onChange={(e) => set("vehicle", e.target.value as FeedView["vehicle"])}
                className="w-auto pr-8"
              >
                <option value="any">Any</option>
                <option value="CAR">Car</option>
                <option value="MOTORBIKE">Motorbike</option>
              </Select>
            </label>
          )}
          {controls.partial && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={view.hidePartial}
                onChange={(e) => set("hidePartial", e.target.checked)}
                className="size-4"
              />
              Hide partial matches
            </label>
          )}
          <p aria-live="polite" className="text-muted ml-auto text-xs">
            Showing {shown.length} of {cards.length}
          </p>
        </div>
      )}
      {shown.length === 0 ? (
        <p className="border-border bg-background/60 text-muted rounded-md border border-dashed p-6 text-sm">
          No matches fit these filters.{" "}
          <button
            type="button"
            onClick={() => setView(DEFAULT_VIEW)}
            className="text-brand font-semibold underline underline-offset-2"
          >
            Show all
          </button>
        </p>
      ) : (
        <ul className="grid items-start gap-4 xl:grid-cols-2">
          {shown.map((c) => (
            <li key={c.tripId}>
              <MatchCard
                card={c}
                footer={
                  <RequestButton
                    myTripId={tripId}
                    otherTripId={c.tripId}
                    status={c.status}
                  />
                }
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
