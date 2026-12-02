"use client";

import { saveMotion } from "./motion-save";
import { setStage, useStage } from "./state";

/** "Motion: on / off" in the header. Off stops every animation and makes the car jump instead of drive. */
export function MotionToggle({ save = false }: { save?: boolean }) {
  const { motion } = useStage();
  const on = motion === "on";
  return (
    <button
      type="button"
      className="header-btn"
      aria-pressed={on}
      title="Turn map and page animations on or off"
      onClick={() => {
        const next = on ? "off" : "on";
        setStage({ motion: next });
        if (save) saveMotion(next);
      }}
    >
      Motion: {on ? "on" : "off"}
    </button>
  );
}
