"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { postJson } from "@/lib/api-client";
import { type FieldErrors, checkLogin, formText } from "@/lib/forms/checks";
import { useSubmitLock } from "@/lib/forms/submit-lock";

/**
 * The button is only disabled (and only looks disabled) while the login request is running.
 * Empty fields are not blocked by a grey button: browsers can autofill the email and password
 * without telling React, so a "disabled" button could still be pressed. Instead the values are read
 * from the form itself when it is sent, and anything missing gets a message next to the field.
 */
export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<FieldErrors>({});
  const { busy, run } = useSubmitLock();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    void run(async () => {
      const values = {
        email: formText(form, "email").trim(),
        password: formText(form, "password"),
      };
      setEmail(values.email);
      setPassword(values.password);
      setError(null);
      const problems = checkLogin(values);
      setFields(problems);
      if (Object.keys(problems).length) return;
      const res = await postJson<{ role: string }>("/api/auth/login", values);
      if (res.ok) {
        router.push("/dashboard");
        router.refresh();
        // Keep the button busy while the dashboard loads, so it cannot be pressed again.
        await new Promise(() => {});
      }
      if (!res.ok && res.error.code === "EMAIL_NOT_VERIFIED") {
        router.push(`/verify?email=${encodeURIComponent(values.email.toLowerCase())}`);
        return;
      }
      if (!res.ok) {
        setFields(res.error.fields ?? {});
        setError(res.error.message);
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate aria-busy={busy}>
      <Field label="Email" htmlFor="email" error={fields.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={fields.email ? true : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field label="Password" htmlFor="password" error={fields.password}>
        <div className="flex gap-2">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            aria-invalid={fields.password ? true : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button
            type="button"
            variant="secondary"
            aria-pressed={showPassword}
            aria-controls="password"
            onClick={() => setShowPassword((s) => !s)}
          >
            {showPassword ? "Hide" : "Show"}
          </Button>
        </div>
      </Field>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" disabled={busy}>
        {busy ? "Logging in…" : "Log in"}
      </Button>
      <p className="text-sm">
        <Link href="/forgot-password" className="text-brand underline">
          Forgot your password?
        </Link>
      </p>
    </form>
  );
}
