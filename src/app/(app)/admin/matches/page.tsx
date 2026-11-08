import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin/guard";
import { listMatchesForAdmin } from "@/lib/admin/service";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Requests and matches · Admin" };

export default function MatchesPage({ searchParams }: PageProps<"/admin/matches">) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true" className="bg-border/60 h-64 animate-pulse rounded-md" />
      }
    >
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

const STATUSES: [string, string][] = [
  ["", "All"],
  ["REQUEST_SENT", "Request sent"],
  ["PENDING", "Pending (admin)"],
  ["MUTUALLY_ACCEPTED", "Both accepted"],
  ["CONFIRMED", "Confirmed"],
  ["DECLINED", "Declined"],
  ["CANCELLED", "Cancelled"],
];
const SOURCE: Record<string, string> = {
  STUDENT_REQUESTED: "Student",
  ADMIN_CREATED: "Admin",
  SYSTEM_SUGGESTED: "System",
};
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/admin/matches">["searchParams"];
}) {
  const admin = await requireAdminPage();
  const sp = await searchParams;
  const status = one(sp.status);
  const page = Number(one(sp.page)) || 1;
  const r = await listMatchesForAdmin(getDb(), admin, {
    status: status || undefined,
    page,
  });
  const href = (s: string, p = 1) => `/admin/matches?${s ? `status=${s}&` : ""}page=${p}`;
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Requests and matches</h1>
      <nav aria-label="Status filter" className="mt-4 flex flex-wrap gap-2">
        {STATUSES.map(([v, l]) => (
          <Link
            key={v}
            href={href(v)}
            aria-current={v === status ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${v === status ? "border-brand bg-brand text-brand-foreground" : "border-border"}`}
          >
            {l}
          </Link>
        ))}
      </nav>
      <p className="text-muted mt-4 text-sm" role="status">
        {r.total} match{r.total === 1 ? "" : "es"} · page {r.page} of {r.pages}
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-muted border-border border-b">
            <tr>
              <th className="py-2 pr-3 font-medium">Provider</th>
              <th className="py-2 pr-3 font-medium">Seeker</th>
              <th className="py-2 pr-3 font-medium">Score</th>
              <th className="py-2 pr-3 font-medium">Status</th>
              <th className="py-2 font-medium">Started by</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((m) => (
              <tr key={m.id} className="border-border border-b">
                <td className="py-2 pr-3">
                  <Link
                    href={`/admin/profiles/${m.provider.id}`}
                    className="text-brand underline"
                  >
                    {m.provider.name}
                  </Link>
                </td>
                <td className="py-2 pr-3">
                  <Link
                    href={`/admin/profiles/${m.seeker.id}`}
                    className="text-brand underline"
                  >
                    {m.seeker.name}
                  </Link>
                </td>
                <td className="py-2 pr-3">{m.score}%</td>
                <td className="py-2 pr-3">{m.status.toLowerCase().replace("_", " ")}</td>
                <td className="py-2">{SOURCE[m.source] ?? m.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.rows.length === 0 && <p className="text-muted py-6 text-sm">Nothing here.</p>}
      </div>
      <nav aria-label="Pages" className="mt-4 flex gap-4 text-sm">
        {r.page > 1 && (
          <Link href={href(status, r.page - 1)} className="text-brand underline">
            Previous
          </Link>
        )}
        {r.page < r.pages && (
          <Link href={href(status, r.page + 1)} className="text-brand underline">
            Next
          </Link>
        )}
      </nav>
    </>
  );
}
