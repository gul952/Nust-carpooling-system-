import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/AuthShell";
import { VerifyForm } from "./VerifyForm";

export const metadata: Metadata = { title: "Verify your email" };

export default function VerifyPage({ searchParams }: PageProps<"/verify">) {
  return (
    <AuthShell
      title="Verify your email"
      subtitle="Enter the 6-digit code we sent to your NUST email."
    >
      <Suspense
        fallback={
          <div aria-busy="true" className="bg-border/60 h-40 animate-pulse rounded-md" />
        }
      >
        <VerifyContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function VerifyContent({
  searchParams,
}: {
  searchParams: PageProps<"/verify">["searchParams"];
}) {
  const raw = (await searchParams).email;
  const email = typeof raw === "string" ? raw : "";
  return <VerifyForm initialEmail={email} />;
}
