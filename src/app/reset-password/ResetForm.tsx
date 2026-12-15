"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { PasswordInput } from "@/components/PasswordInput";
import { postJson } from "@/lib/api-client";
import { type FieldErrors, checkReset, formText } from "@/lib/forms/checks";
import { useSubmitLock } from "@/lib/forms/submit-lock";

export function ResetForm({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [fields, setFields] = useState<FieldErrors>({});
  const { busy, run } = useSubmitLock();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    void run(() => send(form));
  }

  async function send(form: HTMLFormElement) {
    const values = {
      email: (initialEmail || formText(form, "email")).trim(),
      code: formText(form, "code").replace(/\D/g, ""),
      password: formText(form, "password"),
      confirm: formText(form, "confirm"),
    };
    setError(null);
    const problems = checkReset(values);
    setFields(problems);
    if (Object.keys(problems).length) return;
    const res = await postJson("/api/auth/reset", {
      email: values.email,
      code: values.code,
      password: values.password,
    });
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
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate aria-busy={busy}>
      {!initialEmail && (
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
      )}
      <Field label="6-digit code" htmlFor="code" error={fields.code}>
        <Input
          id="code"
          name="code"
          aria-invalid={fields.code ? true : undefined}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
      </Field>
      <Field label="New password" htmlFor="password" error={fields.password}>
        <PasswordInput
          id="password"
          name="password"
          aria-invalid={fields.password ? true : undefined}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Field label="Repeat the new password" htmlFor="confirm" error={fields.confirm}>
        <PasswordInput
          id="confirm"
          name="confirm"
          aria-invalid={fields.confirm ? true : undefined}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </Field>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" disabled={busy}>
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
