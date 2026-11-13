import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your NUST email and we will send you a code to choose a new one."
    >
      <ForgotForm />
      <p className="text-muted mt-6 text-sm">
        Remembered it?{" "}
        <Link href="/login" className="text-brand font-medium underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
