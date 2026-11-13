"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { postJson } from "@/lib/api-client";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await postJson<{ role: string }>("/api/auth/login", { email, password });
    if (res.ok) {
      router.push("/dashboard");
      router.refresh();
      return;
    }
    setBusy(false);
    if (res.error.code === "EMAIL_NOT_VERIFIED") {
      router.push(`/verify?email=${encodeURIComponent(email.trim().toLowerCase())}`);
      return;
    }
    setError(res.error.message);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" disabled={busy || !email || !password}>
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
