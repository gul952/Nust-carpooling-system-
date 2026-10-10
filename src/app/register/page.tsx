import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { DEPARTMENTS } from "@/config/departments";
import { RegisterWizard } from "./RegisterWizard";

export const metadata: Metadata = { title: "Create your account" };

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Scan your NUST ID, confirm your details, and verify your university email."
    >
      <RegisterWizard departments={DEPARTMENTS} />
    </AuthShell>
  );
}
