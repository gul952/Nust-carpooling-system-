"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

export type TabItem = {
  id: string;
  label: string;
  count?: number;
  /** A short highlighted note next to the label, e.g. "2 to answer". */
  badge?: string;
  content: ReactNode;
};

/**
 * Accessible tabs: arrow keys move between them, only the selected panel is shown. The panels are
 * rendered by the server and passed in, so switching tabs needs no extra request.
 */
export function Tabs({
  tabs,
  initial,
  label,
}: {
  tabs: TabItem[];
  initial?: string;
  label: string;
}) {
  const uid = useId();
  const [active, setActive] = useState(initial ?? tabs[0]?.id);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
    if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    setActive(tabs[next].id);
    document.getElementById(`${uid}-tab-${tabs[next].id}`)?.focus();
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        className="border-border flex gap-1 overflow-x-auto border-b"
      >
        {tabs.map((t, i) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${uid}-tab-${t.id}`}
              aria-selected={on}
              aria-controls={`${uid}-panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`focus-visible:outline-brand -mb-px min-h-11 border-b-[3px] px-4 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                on
                  ? "border-accent text-brand"
                  : "text-muted hover:text-brand border-transparent"
              }`}
            >
              {t.label}
              {t.badge && (
                <span className="bg-accent/25 text-accent-text ml-2 rounded-full px-2 py-0.5 text-xs">
                  {t.badge}
                </span>
              )}
              {t.count !== undefined && (
                <span
                  className={`ml-2 rounded-full px-2 py-0.5 text-xs ${on ? "bg-tint text-brand" : "bg-background text-muted"}`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${uid}-panel-${t.id}`}
          aria-labelledby={`${uid}-tab-${t.id}`}
          hidden={t.id !== active}
          className="pt-5"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
