"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui";

/**
 * Ways to reach a matched student. The email opens already written (subject, greeting and the trip
 * it is about), and "Copy email" works where no mail app is set up, such as a lab computer or a
 * phone that only uses Gmail in the browser.
 */
export function ContactButtons({
  email,
  subject,
  body,
}: {
  email: string;
  subject: string;
  body: string;
}) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
    window.setTimeout(() => setCopied(null), 2500);
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-3">
        <a className={buttonClass("primary")} href={href}>
          Contact via university email
        </a>
        <button type="button" className={buttonClass("secondary")} onClick={copy}>
          {copied === "yes" ? "Copied" : "Copy email"}
        </button>
      </div>
      <span role="status" aria-live="polite" className="text-muted text-xs">
        {copied === "yes"
          ? `${email} copied. Paste it into your email app.`
          : copied === "failed"
            ? "Could not copy here. Select the address above instead."
            : ""}
      </span>
    </div>
  );
}
