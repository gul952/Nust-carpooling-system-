"use client";

import { useEffect } from "react";

/**
 * Opens the collapsed section that the page address points to (/profile#looking-for) and scrolls to
 * it, so a link into a closed section lands on something visible.
 */
export function HashOpen() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const el = document.getElementById(id);
      if (el instanceof HTMLDetailsElement && !el.open) {
        el.open = true;
        el.scrollIntoView({ block: "start" });
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
