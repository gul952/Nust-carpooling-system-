import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccountActions } from "@/components/AdminButtons";
import { requireAdminPage } from "@/lib/admin/guard";
import { getProfileForAdmin } from "@/lib/admin/service";
import { getDb } from "@/lib/db";
import { DIRECTION_LABEL } from "@/lib/trips/schedule";

export const metadata: Metadata = { title: "Profile · Admin" };

export default function ProfilePage({ params }: PageProps<"/admin/profiles/[id]">) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="bg-border/60 h-64 animate-pulse rounded-md" />
      }
    >
      <Content params={params} />
    </Suspense>
  );
}

async function Content({
  params,
}: {
  params: PageProps<"/admin/profiles/[id]">["params"];
}) {
  const admin = await requireAdminPage();
  const { id } = await params;
  let p;
  try {
    p = await getProfileForAdmin(getDb(), admin, id);
  } catch {
    return (
      <p className="text-muted">
        Student not found.{" "}
        <Link href="/admin/profiles" className="text-brand underline">
          Back to profiles
        </Link>
      </p>
    );
  }
  const canAct = p.role !== "ADMIN" && p.id !== admin.id;
  return (
    <>
      <Link href="/admin/profiles" className="text-brand text-sm underline">
        All profiles
      </Link>
      <h1 className="mt-2 text-2xl font-bold tracking-tight">{p.name}</h1>
      <p className="text-muted text-sm">
        {p.email} · {p.department} · Batch {p.batch} ·{" "}
        {p.degreeLevel === "MASTERS" ? "Master's" : "Bachelor's"} ·{" "}
        {p.gender === "FEMALE" ? "Female" : "Male"}
      </p>
      <p className="mt-2 text-sm">
        <span className="font-medium">Status:</span> {p.status}
        {p.role === "ADMIN" && " · Administrator"} ·{" "}
        {p.verified ? "NUST email verified" : "Email not verified"} ·{" "}
        <span className="font-medium">Choice:</span> {p.mode ?? "not chosen"}
      </p>
      <p className="text-muted mt-1 text-sm">
        Matches:{" "}
        {Object.entries(p.matchCounts).length
          ? Object.entries(p.matchCounts)
              .map(([s, n]) => `${n} ${s.toLowerCase().replace("_", " ")}`)
              .join(", ")
          : "none"}
      </p>
      {canAct && (
        <div className="mt-4">
          <AccountActions studentId={p.id} status={p.status} />
        </div>
      )}

      <h2 className="mt-8 text-lg font-semibold">Trips ({p.trips.length})</h2>
      <ul className="mt-3 flex flex-col gap-3">
        {p.trips.map((t) => (
          <li
            key={t.id}
            className="border-border bg-surface rounded-md border p-4 text-sm"
          >
            <p className="font-semibold">
              {t.role === "OFFER" ? "Offers a ride" : "Looks for a ride"} ·{" "}
              {t.event ?? "Regular commute"} · {DIRECTION_LABEL[t.direction]} · {t.status}
            </p>
            <ul className="text-muted mt-1">
              {t.schedule.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="mt-2">
              <span className="text-muted">Pickup areas:</span>{" "}
              {t.pickup.join(", ") || "none"} ·{" "}
              <span className="text-muted">Drop-off:</span>{" "}
              {t.dropoff.join(", ") || "none"}
            </p>
            <p>
              <span className="text-muted">Vehicle:</span> {t.vehicle ?? "n/a"}
              {t.seats && ` · ${t.seats}`} · <span className="text-muted">Fare:</span>{" "}
              {t.fare ?? "not set"}
            </p>
            {t.status === "ACTIVE" && (
              <p className="mt-2">
                <Link
                  href={`/admin/pairs?${t.role === "OFFER" ? "provider" : "seeker"}=${t.id}`}
                  className="text-brand underline"
                >
                  Use in manual pairing
                </Link>
              </p>
            )}
          </li>
        ))}
        {p.trips.length === 0 && <li className="text-muted text-sm">No trips yet.</li>}
      </ul>
      <p className="text-muted mt-6 text-xs">
        Exact map points and custom place names are not shown, even to administrators.
      </p>
    </>
  );
}
