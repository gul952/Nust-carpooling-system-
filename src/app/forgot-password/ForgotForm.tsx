"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { postJson } from "@/lib/api-client";
import { type FieldErrors, checkForgot, formText } from "@/lib/forms/checks";
import { useSubmitLock } from "@/lib/forms/submit-lock";

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [fields, setFields] = useState<FieldErrors>({});
  const { busy, run } = useSubmitLock();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    void run(async () => {
      const value = formText(form, "email").trim();
      setEmail(value);
      setError(null);
      const problems = checkForgot({ email: value });
      setFields(problems);
      if (Object.keys(problems).length) return;
      const res = await postJson("/api/auth/forgot", { email: value });
      if (res.ok) return setSent(true);
      setError(res.error.fields?.email ?? res.error.message);
    });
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
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate aria-busy={busy}>
      <Field label="NUST university email" htmlFor="email" error={fields.email}>
        <Input
          id="email"
          name="email"
          aria-invalid={fields.email ? true : undefined}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" disabled={busy}>
        {busy ? "Sending…" : "Send me a code"}
      </Button>
    </form>
  );
}
