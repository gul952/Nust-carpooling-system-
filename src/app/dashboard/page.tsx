import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { LogoutButton } from "./LogoutButton";

export const metadata: Metadata = { title: "Dashboard" };

// With Cache Components the session is a request-time read, so it streams in behind Suspense
// while the static shell renders immediately.
export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your dashboard" className="animate-pulse">
      <div className="bg-border h-7 w-48 rounded" />
      <div className="bg-border/60 mt-8 h-44 rounded-md" />
    </div>
  );
}

async function DashboardContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");

  const rows: [string, string][] = [
    ["Department", student.departmentCode],
    ["Batch", String(student.batch)],
    ["Degree", student.degreeLevel === "BACHELORS" ? "Bachelor's" : "Master's"],
    ["Email", student.email],
  ];

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome, {student.name.split(" ")[0]}
          </h1>
          <p className="text-success mt-1 text-sm">NUST email verified ✓</p>
        </div>
        <LogoutButton />
      </div>
      <dl className="divide-border border-border bg-surface mt-8 divide-y rounded-md border">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm">
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted mt-8 text-sm">
        Your account is ready. Choosing whether to offer or find rides, and creating
        trips, comes next.
      </p>
    </>
  );
}
