"use client";

import { setStage, useStage } from "./state";

/** "Motion: on / off" in the header. Off stops every animation and makes the car jump instead of drive. */
export function MotionToggle() {
  const { motion } = useStage();
  const on = motion === "on";
  return (
    <button
      type="button"
      className="header-btn"
      aria-pressed={on}
      title="Turn map and page animations on or off"
      onClick={() => setStage({ motion: on ? "off" : "on" })}
    >
      Motion: {on ? "on" : "off"}
    </button>
  );
}
