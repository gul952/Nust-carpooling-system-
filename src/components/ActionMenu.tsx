"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A small "More" menu for the actions that are not the main one. It is a native <details>, so it is
 * keyboard and screen-reader friendly, and it also closes on Escape, on a click elsewhere, and after
 * a choice is made.
 */
export function ActionMenu({
  label = "More",
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const close = () => el.removeAttribute("open");
    const onDocClick = (e: MouseEvent) => {
      // composedPath() is fixed when the click starts, so it still includes this menu even if the
      // button that was pressed has since been replaced (as "Delete trip…" is by its confirmation).
      // Checking el.contains(e.target) would see a detached button and wrongly close the menu.
      if (el.open && !e.composedPath().includes(el)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) {
        close();
        el.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary className="border-brand text-brand hover:bg-tint focus-visible:outline-brand inline-flex min-h-11 list-none items-center gap-1.5 rounded-md border bg-white px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
        {label}
        <svg aria-hidden width="14" height="14" viewBox="0 0 16 16">
          <path
            d="M4 6l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </summary>
      <div
        className="border-border absolute right-0 z-20 mt-1 flex min-w-52 flex-col rounded-md border bg-white p-1 shadow-lg"
        onClick={(e) => {
          // A choice was made (a link followed or a button pressed): close the menu, unless the
          // button marked itself as a first step of two (like "Delete trip…").
          const hit = (e.target as HTMLElement).closest("a,button");
          if (hit && !hit.hasAttribute("data-keep-open"))
            ref.current?.removeAttribute("open");
        }}
      >
        {children}
      </div>
    </details>
  );
}

/** One row inside an ActionMenu. */
export const menuItem =
  "hover:bg-tint focus-visible:outline-brand flex min-h-11 w-full items-center rounded px-3 text-left text-sm font-semibold text-brand focus-visible:outline-2 focus-visible:-outline-offset-2";
