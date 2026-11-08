import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin/guard";
import { profileFilterSchema, searchProfiles } from "@/lib/admin/service";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Profiles · Admin" };

export default function ProfilesPage({ searchParams }: PageProps<"/admin/profiles">) {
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

const input = "border-border bg-surface min-h-11 w-full rounded-md border px-3 text-sm";
const STATUS = { ACTIVE: "Active", INACTIVE: "Inactive", REMOVED: "Removed" } as const;

function Select({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value?: string;
  options: [string, string][];
}) {
  return (
    <label className="block text-sm">
      <span className="text-muted">{label}</span>
      <select name={name} defaultValue={value ?? ""} className={input}>
        <option value="">Any</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/admin/profiles">["searchParams"];
}) {
  const admin = await requireAdminPage();
  const raw = await searchParams;
  const flat = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  );
  const parsed = profileFilterSchema.safeParse(flat);
  const db = getDb();
  const departments = await db.department.findMany({ orderBy: { code: "asc" } });
  const filter = parsed.success ? parsed.data : profileFilterSchema.parse({});
  const result = await searchProfiles(db, admin, filter);

  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(filter))
      if (v !== undefined && k !== "page") q.set(k, String(v));
    q.set("page", String(p));
    return `/admin/profiles?${q.toString()}`;
  };

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Profiles</h1>
      {!parsed.success && (
        <p role="alert" className="text-danger mt-3 text-sm">
          Some filters were not understood, so they were ignored.
        </p>
      )}
      <form
        method="get"
        className="border-border bg-surface mt-4 grid gap-3 rounded-md border p-4 sm:grid-cols-4"
      >
        <label className="block text-sm sm:col-span-2">
          <span className="text-muted">Name or email</span>
          <input
            name="q"
            defaultValue={filter.q ?? ""}
            maxLength={80}
            className={input}
          />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="text-muted">Sector or place (for example G-13/1)</span>
          <input
            name="area"
            defaultValue={filter.area ?? ""}
            maxLength={60}
            className={input}
          />
        </label>
        <Select
          name="department"
          label="Department"
          value={filter.department}
          options={departments.map((d) => [d.code, d.code])}
        />
        <label className="block text-sm">
          <span className="text-muted">Batch</span>
          <input
            name="batch"
            inputMode="numeric"
            defaultValue={filter.batch ?? ""}
            className={input}
          />
        </label>
        <Select
          name="degree"
          label="Degree"
          value={filter.degree}
          options={[
            ["BACHELORS", "Bachelor's"],
            ["MASTERS", "Master's"],
          ]}
        />
        <Select
          name="gender"
          label="Gender"
          value={filter.gender}
          options={[
            ["FEMALE", "Female"],
            ["MALE", "Male"],
          ]}
        />
        <Select
          name="mode"
          label="Offer / Find / Either"
          value={filter.mode}
          options={[
            ["OFFER", "Offer a ride"],
            ["FIND", "Find a ride"],
            ["EITHER", "Either"],
          ]}
        />
        <Select
          name="vehicle"
          label="Vehicle"
          value={filter.vehicle}
          options={[
            ["CAR", "Car"],
            ["MOTORBIKE", "Motorbike"],
          ]}
        />
        <Select
          name="tripType"
          label="Trip type"
          value={filter.tripType}
          options={[
            ["REGULAR", "Regular commute"],
            ["ONE_TIME", "One-time / event"],
          ]}
        />
        <Select
          name="status"
          label="Status"
          value={filter.status}
          options={[
            ["ACTIVE", "Active"],
            ["INACTIVE", "Inactive"],
            ["REMOVED", "Removed"],
          ]}
        />
        <div className="flex items-end gap-3 sm:col-span-4">
          <button
            type="submit"
            className="bg-brand text-brand-foreground min-h-11 rounded-md px-5 text-sm font-semibold"
          >
            Search
          </button>
          <Link href="/admin/profiles" className="text-brand text-sm underline">
            Clear
          </Link>
        </div>
      </form>

      <p className="text-muted mt-4 text-sm" role="status">
        {result.total} profile{result.total === 1 ? "" : "s"} · page {result.page} of{" "}
        {result.pages}
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="text-muted border-border border-b">
            <tr>
              <th className="py-2 pr-3 font-medium">Name</th>
              <th className="py-2 pr-3 font-medium">Department</th>
              <th className="py-2 pr-3 font-medium">Choice</th>
              <th className="py-2 pr-3 font-medium">Trips</th>
              <th className="py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((r) => (
              <tr key={r.id} className="border-border border-b">
                <td className="py-2 pr-3">
                  <Link
                    href={`/admin/profiles/${r.id}`}
                    className="text-brand font-medium underline"
                  >
                    {r.name}
                  </Link>
                  <div className="text-muted text-xs">{r.email}</div>
                </td>
                <td className="py-2 pr-3">
                  {r.department} · {r.batch} ·{" "}
                  {r.degreeLevel === "MASTERS" ? "Master's" : "Bachelor's"}
                </td>
                <td className="py-2 pr-3">{r.mode ?? "Not chosen"}</td>
                <td className="py-2 pr-3">{r.trips}</td>
                <td className="py-2">
                  {STATUS[r.status]}
                  {r.role === "ADMIN" && " · Admin"}
                  {!r.verified && " · Unverified"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {result.rows.length === 0 && (
          <p className="text-muted py-6 text-sm">No profiles match.</p>
        )}
      </div>
      <nav aria-label="Pages" className="mt-4 flex gap-4 text-sm">
        {result.page > 1 && (
          <Link href={pageHref(result.page - 1)} className="text-brand underline">
            Previous
          </Link>
        )}
        {result.page < result.pages && (
          <Link href={pageHref(result.page + 1)} className="text-brand underline">
            Next
          </Link>
        )}
      </nav>
    </>
  );
}
