"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { postJson } from "@/lib/api-client";

export function ResetForm({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    const res = await postJson("/api/auth/reset", { email, code, password });
    setBusy(false);
    if (res.ok) return setDone(true);
    setError(
      res.error.fields?.password ??
        res.error.fields?.code ??
        res.error.fields?.email ??
        res.error.message,
    );
  }

  if (done)
    return (
      <div className="flex flex-col gap-4" role="status">
        <p>
          Your password was changed and you were signed out everywhere. Log in with the
          new one.
        </p>
        <Link
          href="/login"
          className="bg-brand text-brand-foreground inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold"
        >
          Log in
        </Link>
      </div>
    );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {!initialEmail && (
        <Field label="NUST university email" htmlFor="email">
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
      )}
      <Field label="6-digit code" htmlFor="code">
        <Input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
      </Field>
      <Field label="New password" htmlFor="password">
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Field label="Repeat the new password" htmlFor="confirm">
        <Input
          id="confirm"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </Field>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" disabled={busy || !email || code.length !== 6 || !password}>
        {busy ? "Saving…" : "Change password"}
      </Button>
      <p className="text-muted text-sm">
        No code?{" "}
        <Link href="/forgot-password" className="text-brand underline">
          Ask for a new one
        </Link>
      </p>
    </form>
  );
}
