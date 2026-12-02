"use client";

import { useEffect } from "react";
import { saveMotion } from "./motion-save";
import { getStage, setStage } from "./state";

/**
 * Brings the animation choice saved on the account to this device. A choice saved on the account
 * wins over what this browser remembers, so it is the same everywhere. An account that never chose
 * adopts the choice this browser already made, if any, so nobody has to choose twice.
 */
export function MotionApply({ saved }: { saved: boolean | null }) {
  useEffect(() => {
    if (saved === null) {
      try {
        const local = localStorage.getItem("nc-motion");
        if (local === "on" || local === "off") saveMotion(local);
      } catch {
        // Private mode: nothing to adopt.
      }
      return;
    }
    const wanted = saved ? "on" : "off";
    if (getStage().motion !== wanted) setStage({ motion: wanted });
  }, [saved]);
  return null;
}
