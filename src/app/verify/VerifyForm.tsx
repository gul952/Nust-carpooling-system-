"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Field, Input, Steps } from "@/components/ui";
import { postJson } from "@/lib/api-client";

export function VerifyForm({ initialEmail }: { initialEmail: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(initialEmail ? 60 : 0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    const res = await postJson("/api/auth/verify", { email, code });
    if (res.ok) {
      router.push("/dashboard");
      router.refresh();
      return;
    }
    setBusy(false);
    setError(res.error.fields?.code ?? res.error.fields?.email ?? res.error.message);
  }

  async function resend() {
    setError(null);
    setInfo(null);
    const res = await postJson("/api/auth/resend", { email });
    if (res.ok) {
      setInfo("If that email is waiting for verification, a new code is on its way.");
      setCooldown(60);
    } else {
      setError(res.error.fields?.email ?? res.error.message);
      if (res.error.retryAfterSeconds) setCooldown(res.error.retryAfterSeconds);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Steps
        labels={["Scan ID", "Your details", "Account", "Verify email"]}
        current={4}
      />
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
      <Field label="Verification code" htmlFor="code">
        <Input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="123456"
          className="text-center text-2xl tracking-[0.4em]"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
      </Field>
      {error && <Alert>{error}</Alert>}
      {info && <Alert tone="info">{info}</Alert>}
      <Button type="submit" disabled={busy || code.length !== 6 || !email}>
        {busy ? "Verifying…" : "Verify and continue"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={resend}
        disabled={cooldown > 0 || !email}
      >
        {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
      </Button>
      <p className="text-muted text-xs">
        Codes expire after 15 minutes. Check your spam folder if it doesn&apos;t arrive.
      </p>
    </form>
  );
}
