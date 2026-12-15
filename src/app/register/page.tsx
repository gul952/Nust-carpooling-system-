import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/AuthShell";
import { RedirectIfSignedIn } from "@/components/RedirectIfSignedIn";
import { DEPARTMENTS } from "@/config/departments";
import { RegisterWizard } from "./RegisterWizard";

export const metadata: Metadata = { title: "Create your account" };

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Scan your NUST ID, confirm your details, and verify your university email."
    >
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <RegisterWizard departments={DEPARTMENTS} />
    </AuthShell>
  );
}
