import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/AuthShell";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage({
  searchParams,
}: PageProps<"/reset-password">) {
  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Enter the 6-digit code from your email and your new password."
    >
      <Suspense
        fallback={
          <div aria-busy="true" className="bg-border/60 h-40 animate-pulse rounded-md" />
        }
      >
        <Content searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/reset-password">["searchParams"];
}) {
  const raw = (await searchParams).email;
  return <ResetForm initialEmail={typeof raw === "string" ? raw : ""} />;
}
