import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/AuthShell";
import { RedirectIfSignedIn } from "@/components/RedirectIfSignedIn";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <AuthShell title="Log in" subtitle="Welcome back.">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <LoginForm />
      <p className="text-muted mt-6 text-sm">
        New here?{" "}
        <Link href="/register" className="text-brand font-medium underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
