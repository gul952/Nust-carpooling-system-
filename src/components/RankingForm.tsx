"use client";

import { useState } from "react";
import { postJson } from "@/lib/api-client";
import {
  DEFAULT_RANKING,
  FACTOR_INFO,
  RANK_STEPS,
  type FactorKey,
} from "@/lib/matching/priorities";

/**
 * "What matters most to you?" The student puts five things in order; the order becomes the weights
 * in their match percentage. Up and Down buttons (no dragging), so it works with a keyboard and a
 * screen reader. Every move is saved at once; nothing to submit. Never touched = the default order.
 */
export function RankingForm({ initial }: { initial: FactorKey[] | null }) {
  const [order, setOrder] = useState<FactorKey[]>(
    initial && initial.length === 5 ? initial : [...DEFAULT_RANKING],
  );
  const [status, setStatus] = useState("");

  async function save(next: FactorKey[], isDefault: boolean) {
    setStatus("Saving...");
    const res = await postJson("/api/profile/priorities", {
      ranking: isDefault ? [] : next,
    });
    setStatus(res.ok ? "Saved." : res.error.message);
  }

  function move(i: number, by: -1 | 1) {
    const j = i + by;
    if (j < 0 || j > 4) return;
    const next = [...order];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setOrder(next);
    void save(next, false);
  }

  function reset() {
    const next = [...DEFAULT_RANKING];
    setOrder(next);
    void save(next, true);
  }

  const isDefault = order.every((k, i) => k === DEFAULT_RANKING[i]);

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2" aria-label="Your order, most important first">
        {order.map((key, i) => (
          <li
            key={key}
            className="border-border bg-surface flex items-center gap-3 rounded-md border px-3 py-2"
          >
            <span
              aria-hidden="true"
              className="bg-brand text-brand-foreground inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold"
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{FACTOR_INFO[key].title}</span>
              <span className="text-muted block text-sm">{FACTOR_INFO[key].help}</span>
            </span>
            <span className="text-muted hidden text-xs sm:block">
              counts {RANK_STEPS[i]}%
            </span>
            <span className="flex gap-1">
              <button
                type="button"
                onClick={() => move(i, -1)}
                disabled={i === 0}
                aria-label={`Move ${FACTOR_INFO[key].title} up`}
                className="border-border focus-visible:outline-brand rounded border px-2.5 py-1.5 text-sm font-semibold focus-visible:outline-2 disabled:opacity-40"
              >
                <span aria-hidden="true">↑</span>
              </button>
              <button
                type="button"
                onClick={() => move(i, 1)}
                disabled={i === 4}
                aria-label={`Move ${FACTOR_INFO[key].title} down`}
                className="border-border focus-visible:outline-brand rounded border px-2.5 py-1.5 text-sm font-semibold focus-visible:outline-2 disabled:opacity-40"
              >
                <span aria-hidden="true">↓</span>
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          onClick={reset}
          disabled={isDefault}
          className="text-brand font-semibold underline underline-offset-2 disabled:no-underline disabled:opacity-40"
        >
          Back to the usual order
        </button>
        <span role="status" aria-live="polite" className="text-muted">
          {status}
        </span>
      </div>
    </div>
  );
}
