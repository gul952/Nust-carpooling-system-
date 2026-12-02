"use client";

import { useState } from "react";
import { postJson } from "@/lib/api-client";

/** Opt in to one email when a strong new match appears (at most one a day). Off unless chosen. */
export function NotifyToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [msg, setMsg] = useState("");
  return (
    <div className="flex flex-col gap-1">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={on}
          onChange={async (e) => {
            const next = e.target.checked;
            setOn(next);
            setMsg("");
            const res = await postJson("/api/profile/notifications", { notify: next });
            if (!res.ok) {
              setOn(!next);
              setMsg(res.error.message);
            }
          }}
          className="mt-1 size-4"
        />
        <span>
          <span className="block font-semibold">Email me about strong new matches</span>
          <span className="text-muted block text-sm">
            At most one email a day, and only for a match of 85% or more. The email never
            names the other student.
          </span>
        </span>
      </label>
      <span role="status" aria-live="polite" className="text-sm text-red-700">
        {msg}
      </span>
    </div>
  );
}
