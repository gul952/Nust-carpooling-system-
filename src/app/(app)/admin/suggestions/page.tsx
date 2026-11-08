import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SendPairButton } from "@/components/AdminButtons";
import { requireAdminPage } from "@/lib/admin/guard";
import { suggestedPairs } from "@/lib/admin/service";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Suggested pairs · Admin" };

export default function SuggestionsPage() {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="bg-border/60 h-64 animate-pulse rounded-md" />
      }
    >
      <Content />
    </Suspense>
  );
}

const STATUS_TEXT: Record<string, string> = {
  SYSTEM_SUGGESTED: "Suggested",
  REQUEST_SENT: "Request sent by a student",
  PENDING: "Sent by admin, waiting",
  MUTUALLY_ACCEPTED: "Both accepted",
  CONFIRMED: "Confirmed",
};

async function Content() {
  const admin = await requireAdminPage();
  const rows = await suggestedPairs(getDb(), admin);
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Suggested pairs</h1>
      <p className="text-muted mt-1 text-sm">
        The strongest pairs among all active trips (70% or more), best first. Sending one
        shows it to both students as a request; nothing is decided until both accept.
      </p>
      {rows.length === 0 ? (
        <p className="border-border text-muted mt-6 rounded-md border border-dashed p-5 text-sm">
          No strong pairs right now.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-muted border-border border-b">
              <tr>
                <th className="py-2 pr-3 font-medium">Provider</th>
                <th className="py-2 pr-3 font-medium">Seeker</th>
                <th className="py-2 pr-3 font-medium">Score</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={`${r.providerTripId}:${r.seekerTripId}`}
                  className="border-border border-b align-top"
                >
                  <td className="py-2 pr-3">
                    <Link
                      href={`/admin/profiles/${r.provider.id}`}
                      className="text-brand underline"
                    >
                      {r.provider.name}
                    </Link>
                    <div className="text-muted text-xs">
                      {r.provider.department} · {r.provider.batch}
                    </div>
                  </td>
                  <td className="py-2 pr-3">
                    <Link
                      href={`/admin/profiles/${r.seeker.id}`}
                      className="text-brand underline"
                    >
                      {r.seeker.name}
                    </Link>
                    <div className="text-muted text-xs">
                      {r.seeker.department} · {r.seeker.batch}
                    </div>
                  </td>
                  <td className="py-2 pr-3 font-semibold">{r.score}%</td>
                  <td className="py-2 pr-3">{STATUS_TEXT[r.status] ?? r.status}</td>
                  <td className="py-2">
                    {r.status === "SYSTEM_SUGGESTED" ? (
                      <div className="flex flex-col gap-2">
                        <SendPairButton
                          providerTripId={r.providerTripId}
                          seekerTripId={r.seekerTripId}
                        />
                        <Link
                          href={`/admin/pairs?provider=${r.providerTripId}&seeker=${r.seekerTripId}`}
                          className="text-brand text-xs underline"
                        >
                          Review details
                        </Link>
                      </div>
                    ) : (
                      <span className="text-muted">Already in progress</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
