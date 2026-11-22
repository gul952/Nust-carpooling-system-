"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { postJson } from "@/lib/api-client";
import { MODE_OPTIONS, type Mode } from "@/lib/profile/labels";
import { closedRoles, type TripRole } from "@/lib/profile/mode";
import type { ModeImpact } from "@/lib/profile/service";

const SIDE = {
  FIND: { name: "ride seeker", short: "as a ride seeker" },
  OFFER: { name: "ride provider", short: "as a ride provider" },
} as const satisfies Record<TripRole, { name: string; short: string }>;

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** What choosing `mode` would close, in the student's own numbers. Empty when nothing is closed. */
function consequences(mode: Mode, current: Mode | null, impact?: ModeImpact) {
  if (!current || mode === current) return null;
  const closed = closedRoles(mode).filter((r) => !closedRoles(current).includes(r));
  if (closed.length === 0) return null;
  const role = closed[0];
  const i = impact?.[role] ?? { trips: 0, open: 0, agreed: 0 };
  const lines: string[] = [];
  if (i.trips > 0)
    lines.push(
      `${plural(i.trips, "trip")} ${SIDE[role].short} will be kept but hidden. Choose Either again to bring ${i.trips === 1 ? "it" : "them"} back.`,
    );
  if (i.open > 0)
    lines.push(
      `${plural(i.open, "request")} still waiting on ${i.open === 1 ? "that side" : "those trips"} will be withdrawn. A withdrawn request can't be sent again to the same ${i.open === 1 ? "student" : "students"}.`,
    );
  if (i.agreed > 0)
    lines.push(
      `${plural(i.agreed, "carpool")} you already agreed ${i.agreed === 1 ? "stays" : "stay"} in Requests until you cancel ${i.agreed === 1 ? "it" : "them"}.`,
    );
  return { role, lines, withdraw: i.open };
}

/** The "What are you looking for?" choice. Used for first-time onboarding and in the profile. */
export function ModePicker({
  current,
  saveLabel = "Save",
  impact,
}: {
  current: Mode | null;
  saveLabel?: string;
  /** The student's own trips and requests per side, to explain what a switch would do. */
  impact?: ModeImpact;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Mode | null>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const effect = selected ? consequences(selected, current, impact) : null;

  async function save() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    const res = await postJson<{ mode: Mode; withdrawn: number }>("/api/profile/mode", {
      mode: selected,
    });
    setBusy(false);
    if (res.ok) {
      const n = res.data.withdrawn;
      setSaved(
        n > 0
          ? `Saved. ${plural(n, "waiting request")} ${n === 1 ? "was" : "were"} withdrawn.`
          : "Saved.",
      );
      router.refresh();
    } else setError(res.error.message);
  }

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="grid gap-2 sm:grid-cols-3">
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
                setSaved(null);
              }}
              className="sr-only"
            />
            <span className="text-brand font-semibold">{o.title}</span>
            <span className="text-muted text-sm">{o.description}</span>
          </label>
        ))}
      </fieldset>

      {effect && (
        <div
          role="status"
          className="border-border bg-warning-tint rounded-md border p-3 text-sm"
        >
          <p className="font-semibold">
            You will no longer see the {SIDE[effect.role].name} side.
          </p>
          {effect.lines.length > 0 ? (
            <ul className="mt-1 list-disc pl-5">
              {effect.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted mt-0.5">
              It disappears from your dashboard, trips and matches. You have nothing on it
              right now.
            </p>
          )}
        </div>
      )}

      {error && <Alert>{error}</Alert>}
      {saved && <Alert tone="info">{saved}</Alert>}
      <div>
        <Button onClick={save} disabled={busy || !selected || selected === current}>
          {busy
            ? "Saving…"
            : effect && effect.withdraw > 0
              ? `Save and withdraw ${plural(effect.withdraw, "request")}`
              : saveLabel}
        </Button>
      </div>
    </div>
  );
}
