"use client";

import { useId, useMemo, useState } from "react";
import { Input } from "@/components/ui";
import { closestPlaces } from "@/lib/place-match";

export type PickerItem = { code: string; name: string };
export type PickerGroup = { title: string; items: PickerItem[] };

/**
 * Choose places from our own list, never free text. Typing shows the closest listed places (ignoring
 * case, spaces and punctuation, forgiving small typos); pressing Enter takes the best one. The whole
 * list is only shown when the student asks for it ("Browse the list"), so the form stays short.
 */
export function PlacePicker({
  id,
  label,
  help,
  placeholder,
  items,
  groups,
  selected,
  onChange,
  text,
  onText,
  max = 24,
  browseLabel = "Browse the list",
}: {
  id: string;
  label: string;
  help?: string;
  placeholder?: string;
  items: readonly PickerItem[];
  /** When given, "Browse the list" shows these groups; otherwise it shows `items` as one list. */
  groups?: readonly PickerGroup[];
  selected: readonly string[];
  onChange: (codes: string[]) => void;
  text: string;
  onText: (text: string) => void;
  max?: number;
  browseLabel?: string;
}) {
  const uid = useId();
  const [browse, setBrowse] = useState(false);
  const byCode = useMemo(() => new Map(items.map((i) => [i.code, i])), [items]);
  const free = useMemo(
    () => items.filter((i) => !selected.includes(i.code)),
    [items, selected],
  );
  const suggestions = text.trim() ? closestPlaces(free, text) : [];
  const full = selected.length >= max;

  const add = (code: string) => {
    if (!selected.includes(code) && !full) onChange([...selected, code]);
    onText("");
  };
  const toggle = (code: string) =>
    onChange(
      selected.includes(code)
        ? selected.filter((c) => c !== code)
        : full
          ? [...selected]
          : [...selected, code],
    );

  const chip =
    "border-field bg-surface hover:bg-tint min-h-9 rounded-full border px-3 py-1 text-sm";
  const sets = groups ?? [{ title: "", items: [...items] }];

  return (
    <div className="flex flex-col gap-2">
      <div>
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {help && (
          <p className="text-muted text-xs" id={`${uid}-help`}>
            {help}
          </p>
        )}
      </div>

      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={`Chosen: ${label}`}>
          {selected.map((c) => (
            <li key={c}>
              <button
                type="button"
                onClick={() => onChange(selected.filter((x) => x !== c))}
                aria-label={`Remove ${byCode.get(c)?.name ?? c}`}
                className="border-brand bg-tint text-brand hover:bg-tint/60 min-h-9 rounded-full border px-3 py-1 text-sm font-medium"
              >
                {byCode.get(c)?.name ?? c} ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <Input
        id={id}
        placeholder={placeholder}
        value={text}
        autoComplete="off"
        aria-describedby={help ? `${uid}-help` : undefined}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (suggestions[0]) add(suggestions[0].code);
          }
        }}
      />

      <div aria-live="polite" className="flex flex-col gap-1">
        {suggestions.length > 0 && (
          <>
            <p className="text-muted text-xs">
              Closest matches. Choose one (Enter picks the first).
            </p>
            <ul className="flex flex-wrap gap-2">
              {suggestions.map((p) => (
                <li key={p.code}>
                  <button
                    type="button"
                    onClick={() => add(p.code)}
                    disabled={full}
                    className={chip}
                  >
                    + {p.name}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {text.trim() && suggestions.length === 0 && (
          <p className="text-muted text-xs">
            Nothing on the list is close to “{text.trim()}”. Check the spelling, or{" "}
            {browseLabel.toLowerCase()}.
          </p>
        )}
        {full && <p className="text-muted text-xs">That is the most you can add.</p>}
      </div>

      <div>
        <button
          type="button"
          onClick={() => setBrowse((b) => !b)}
          aria-expanded={browse}
          aria-controls={`${uid}-list`}
          className="text-brand text-sm underline"
        >
          {browse ? "Hide the list" : browseLabel}
        </button>
      </div>
      {browse && (
        <div
          id={`${uid}-list`}
          className="border-border flex max-h-72 flex-col gap-4 overflow-y-auto rounded-md border p-3"
        >
          {sets.map((g) => (
            <fieldset key={g.title || "all"}>
              {g.title && (
                <legend className="mb-1.5 text-sm font-medium">{g.title}</legend>
              )}
              <div className="flex flex-wrap gap-2">
                {g.items.map((p) => {
                  const on = selected.includes(p.code);
                  return (
                    <label
                      key={p.code}
                      className={`has-[:focus-visible]:outline-brand cursor-pointer rounded-full border px-3 py-1.5 text-sm has-[:focus-visible]:outline-2 ${
                        on
                          ? "border-brand bg-brand text-brand-foreground"
                          : "border-field bg-surface hover:bg-tint"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={on}
                        onChange={() => toggle(p.code)}
                      />
                      {p.name}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}
