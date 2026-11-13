"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { postJson } from "@/lib/api-client";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await postJson("/api/auth/forgot", { email });
    setBusy(false);
    if (res.ok) return setSent(true);
    setError(res.error.fields?.email ?? res.error.message);
  }

  if (sent)
    return (
      <div className="flex flex-col gap-4" role="status">
        <p>
          If an account exists for that email, a 6-digit code is on its way. It works for
          15 minutes.
        </p>
        <Link
          href={`/reset-password?email=${encodeURIComponent(email.trim().toLowerCase())}`}
          className="bg-brand text-brand-foreground inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold"
        >
          I have my code
        </Link>
      </div>
    );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="NUST university email" htmlFor="email">
        <Input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" disabled={busy || !email}>
        {busy ? "Sending…" : "Send me a code"}
      </Button>
    </form>
  );
}
