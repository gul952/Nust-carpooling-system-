import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin/guard";
import { adminOverview } from "@/lib/admin/service";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="bg-border/60 h-48 animate-pulse rounded-md" />
      }
    >
      <Content />
    </Suspense>
  );
}

function Tile({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link
      href={href}
      className="border-border bg-surface hover:bg-tint border-t-brand rounded-md border border-t-4 p-4"
    >
      <p className="text-brand font-serif text-3xl font-bold">{value}</p>
      <p className="text-muted text-sm">{label}</p>
    </Link>
  );
}

async function Content() {
  const admin = await requireAdminPage();
  const o = await adminOverview(getDb(), admin);
  const m = (s: string) => o.matches[s] ?? 0;
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Admin</h1>
      <section className="mt-6">
        <h2 className="text-lg font-semibold">Students</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile
            label="Active"
            value={o.students.ACTIVE ?? 0}
            href="/admin/profiles?status=ACTIVE"
          />
          <Tile
            label="Inactive"
            value={o.students.INACTIVE ?? 0}
            href="/admin/profiles?status=INACTIVE"
          />
          <Tile
            label="Removed"
            value={o.students.REMOVED ?? 0}
            href="/admin/profiles?status=REMOVED"
          />
          <Tile label="Active trips" value={o.activeTrips} href="/admin/suggestions" />
        </div>
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">Requests and matches</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile
            label="Request sent"
            value={m("REQUEST_SENT")}
            href="/admin/matches?status=REQUEST_SENT"
          />
          <Tile
            label="Pending (admin)"
            value={m("PENDING")}
            href="/admin/matches?status=PENDING"
          />
          <Tile
            label="Both accepted"
            value={m("MUTUALLY_ACCEPTED")}
            href="/admin/matches?status=MUTUALLY_ACCEPTED"
          />
          <Tile
            label="Confirmed"
            value={m("CONFIRMED")}
            href="/admin/matches?status=CONFIRMED"
          />
        </div>
      </section>
      <p className="text-muted mt-8 text-sm">
        You never force a match: a pairing you send is shown to both students as a
        request, and their profiles are revealed only after both accept.
      </p>
    </>
  );
}
