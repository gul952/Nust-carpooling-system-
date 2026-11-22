"use client";

import { saveMotion } from "./motion-save";
import { setStage, useStage } from "./state";

const OPTIONS = [
  {
    value: "on" as const,
    title: "Animations on",
    description: "The car drives across the campus map as you move between pages.",
  },
  {
    value: "off" as const,
    title: "Animations off",
    description: "The map stays still and pages open straight away.",
  },
];

/** Shown during first-time setup and in the profile. Applies at once and is saved on the account. */
export function MotionChoice() {
  const { motion } = useStage();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">Map animation</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <label
            key={o.value}
            className={`has-[:focus-visible]:outline-brand flex cursor-pointer flex-col gap-0.5 rounded-md border px-4 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
              motion === o.value
                ? "border-brand bg-tint ring-brand ring-1"
                : "border-border bg-surface hover:bg-background"
            }`}
          >
            <input
              type="radio"
              name="motion"
              value={o.value}
              checked={motion === o.value}
              onChange={() => {
                setStage({ motion: o.value });
                saveMotion(o.value);
              }}
              className="sr-only"
            />
            <span className="font-semibold">{o.title}</span>
            <span className="text-muted text-sm">{o.description}</span>
          </label>
        ))}
      </div>
      <p className="text-muted text-xs">
        Saved to your account, so it is the same on every device. You can change it any
        time with the Motion button at the top of the page.
      </p>
    </fieldset>
  );
}
