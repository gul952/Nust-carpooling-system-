"use client";

import { useId, useState, type ReactNode } from "react";
import { Select } from "@/components/ui";

export type SwitcherItem = { id: string; label: string; content: ReactNode };

/**
 * One trip's content at a time. With several trips a drop-down chooses which one to look at, so the
 * page is not a long stack of lists; with a single trip it just shows its name. The content of every
 * trip is rendered by the server and passed in, so switching needs no extra request.
 */
export function TripSwitcher({ label, items }: { label: string; items: SwitcherItem[] }) {
  const uid = useId();
  const [id, setId] = useState(items[0]?.id);
  if (items.length === 0) return null;
  return (
    <div>
      {items.length > 1 ? (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={`${uid}-trip`} className="text-sm font-semibold">
            {label}
          </label>
          <Select
            id={`${uid}-trip`}
            value={id}
            onChange={(e) => setId(e.target.value)}
            className="max-w-full sm:w-auto sm:min-w-72"
          >
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
          </Select>
        </div>
      ) : (
        <h2 className="text-lg font-semibold">{items[0].label}</h2>
      )}
      {items.map((i) => (
        <div key={i.id} hidden={items.length > 1 && i.id !== id} className="mt-4">
          {i.content}
        </div>
      ))}
    </div>
  );
}
