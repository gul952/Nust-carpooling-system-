import Link from "next/link";
import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin/guard";

const link =
  "rounded-md px-3 py-2 text-sm font-medium hover:bg-background focus-visible:outline-2 focus-visible:outline-brand";

// The shell is behind Suspense and checks the session itself, so a student who types the address
// gets a plain "not found" and never sees that an admin area exists. Each page checks again.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="mx-auto w-full max-w-5xl flex-1 px-6 py-8" />
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
      <nav
        aria-label="Admin"
        className="border-border mb-6 flex flex-wrap gap-1 border-b pb-3"
      >
        <Link href="/admin" className={link}>
          Overview
        </Link>
        <Link href="/admin/profiles" className={link}>
          Profiles
        </Link>
        <Link href="/admin/suggestions" className={link}>
          Suggested pairs
        </Link>
        <Link href="/admin/pairs" className={link}>
          Manual pairing
        </Link>
        <Link href="/admin/matches" className={link}>
          Requests and matches
        </Link>
      </nav>
      {children}
    </div>
  );
}
