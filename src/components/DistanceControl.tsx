"use client";

import { useId } from "react";
import {
  MAX_RADIUS_M,
  MIN_RADIUS_M,
  RADIUS_CHOICES,
  parseDistance,
  radiusLabel,
  travelHint,
  type Radius,
} from "@/lib/trips/locations";

type Props = {
  side: "OFFER" | "FIND";
  label: string;
  hint: string;
  radius: Radius;
  /** Text typed by the student. null means a quick pick is selected. */
  customText: string | null;
  onChange: (next: { radius: Radius; customText: string | null }) => void;
  /** True when the distance is measured from a sector centre (sectors are about a kilometre wide). */
  measuredFromSector: boolean;
};

const chip =
  "cursor-pointer rounded-full border px-3 py-1.5 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand";

/**
 * Distance picker: quick picks for the common cases, plus "Type a distance" for anything between
 * 100 m and 30 km ("150 m", "1.5 km"). Shows a rough walking or driving time so numbers feel real.
 */
export function DistanceControl({
  side,
  label,
  hint,
  radius,
  customText,
  onChange,
  measuredFromSector,
}: Props) {
  const groupId = useId();
  const typing = customText !== null;

  const parsed = typing ? parseDistance(customText) : radius === "ANY" ? "ANY" : radius;
  let problem: string | null = null;
  if (typing && customText.trim() !== "") {
    if (parsed === null) problem = "Enter a distance like 150 m or 1.5 km.";
    else if (parsed !== "ANY" && parsed < MIN_RADIUS_M)
      problem = "The smallest distance is 100 m.";
    else if (parsed !== "ANY" && parsed > MAX_RADIUS_M)
      problem = "The largest distance is 30 km. Choose “As far as needed” for more.";
  }
  const valid = parsed !== null && !problem;
  const summary =
    valid && parsed !== null
      ? [radiusLabel(parsed), travelHint(side, parsed)].filter(Boolean).join(" · ")
      : null;
  const small =
    valid && parsed !== null && parsed !== "ANY" && parsed < 500 && measuredFromSector;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      <p className="text-muted text-xs">{hint}</p>
      <div className="flex flex-wrap gap-2">
        {RADIUS_CHOICES.map((r) => {
          const on = !typing && radius === r;
          return (
            <label
              key={String(r)}
              className={`${chip} ${on ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:bg-background"}`}
            >
              <input
                type="radio"
                name={groupId}
                className="sr-only"
                checked={on}
                onChange={() => onChange({ radius: r, customText: null })}
              />
              {radiusLabel(r)}
            </label>
          );
        })}
        <label
          className={`${chip} ${typing ? "border-brand bg-brand text-brand-foreground" : "border-border bg-surface hover:bg-background"}`}
        >
          <input
            type="radio"
            name={groupId}
            className="sr-only"
            checked={typing}
            onChange={() =>
              onChange({
                radius,
                customText: radius === "ANY" ? "" : radiusLabel(radius),
              })
            }
          />
          Type a distance
        </label>
      </div>

      {typing && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${groupId}-text`} className="sr-only">
            Distance
          </label>
          <input
            id={`${groupId}-text`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="e.g. 150 m or 1.5 km"
            value={customText}
            onChange={(e) => onChange({ radius, customText: e.target.value })}
            aria-invalid={!!problem}
            aria-describedby={`${groupId}-note`}
            className="border-border bg-surface placeholder:text-muted focus-visible:outline-brand min-h-11 w-full rounded-md border px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 sm:max-w-xs"
          />
        </div>
      )}

      <p
        id={`${groupId}-note`}
        aria-live="polite"
        className={`text-xs ${problem ? "text-danger" : "text-muted"}`}
      >
        {problem ??
          (summary
            ? `= ${summary}`
            : typing
              ? "Between 100 m and 30 km."
              : (summary && `${summary}`) || "")}
      </p>
      {!typing && summary && <span className="sr-only">{summary}</span>}
      {small && (
        <p className="border-border bg-surface text-muted rounded-md border px-3 py-2 text-xs">
          A sector is about a kilometre wide and the distance is measured from its centre.
          For a short distance like this, drop a pin on the map at your exact spot
          instead.
        </p>
      )}
    </fieldset>
  );
}
