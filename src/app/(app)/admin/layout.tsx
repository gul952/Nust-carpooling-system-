import Link from "next/link";
import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin/guard";

const link =
  "text-brand hover:bg-tint focus-visible:outline-brand inline-flex min-h-10 items-center rounded-md px-3 text-sm font-semibold focus-visible:outline-2";

// The shell is behind Suspense and checks the session itself, so a student who types the address
// gets a plain "not found" and never sees that an admin area exists. Each page checks again.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <div
          aria-busy="true"
          className="admin-root mx-auto w-full max-w-5xl flex-1 px-5 py-7 sm:px-8"
        />
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  return (
    <div className="admin-root mx-auto w-full max-w-5xl flex-1 px-5 py-7 sm:px-8">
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
