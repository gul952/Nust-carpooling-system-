"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { postJson } from "@/lib/api-client";
import { MODE_OPTIONS, type Mode } from "@/lib/profile/labels";

/** The "What are you looking for?" choice. Used for first-time onboarding and in the profile. */
export function ModePicker({
  current,
  saveLabel = "Save",
}: {
  current: Mode | null;
  saveLabel?: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Mode | null>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    const res = await postJson("/api/profile/mode", { mode: selected });
    setBusy(false);
    if (res.ok) {
      setSaved(true);
      router.refresh();
    } else setError(res.error.message);
  }

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">What are you looking for?</legend>
        {MODE_OPTIONS.map((o) => (
          <label
            key={o.value}
            className={`has-[:focus-visible]:outline-brand flex cursor-pointer flex-col gap-0.5 rounded-md border px-4 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
              selected === o.value
                ? "border-brand bg-tint ring-brand ring-1"
                : "border-field bg-surface hover:bg-tint"
            }`}
          >
            <input
              type="radio"
              name="mode"
              value={o.value}
              checked={selected === o.value}
              onChange={() => {
                setSelected(o.value);
                setSaved(false);
              }}
              className="sr-only"
            />
            <span className="text-brand font-semibold">{o.title}</span>
            <span className="text-muted text-sm">{o.description}</span>
          </label>
        ))}
      </fieldset>
      {error && <Alert>{error}</Alert>}
      {saved && <Alert tone="info">Saved.</Alert>}
      <Button onClick={save} disabled={busy || !selected || selected === current}>
        {busy ? "Saving…" : saveLabel}
      </Button>
    </div>
  );
}
