import type { Metadata } from "next";
import { Suspense } from "react";
import { SendPairButton } from "@/components/AdminButtons";
import { requireAdminPage } from "@/lib/admin/guard";
import { previewPair, tripsForPicker, type PairPreview } from "@/lib/admin/service";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Manual pairing · Admin" };

export default function PairsPage({ searchParams }: PageProps<"/admin/pairs">) {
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
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/admin/pairs">["searchParams"];
}) {
  const admin = await requireAdminPage();
  const sp = await searchParams;
  const provider = one(sp.provider).slice(0, 60);
  const seeker = one(sp.seeker).slice(0, 60);
  const pq = one(sp.pq).slice(0, 80);
  const sq = one(sp.sq).slice(0, 80);
  const db = getDb();
  const [providers, seekers] = await Promise.all([
    tripsForPicker(db, admin, "OFFER", pq || undefined),
    tripsForPicker(db, admin, "FIND", sq || undefined),
  ]);

  let preview: PairPreview | null = null;
  let problem: string | null = null;
  if (provider && seeker) {
    try {
      preview = await previewPair(db, admin, provider, seeker);
    } catch (e) {
      problem = e instanceof Error ? e.message : "Could not compare these trips.";
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Manual pairing</h1>
      <p className="text-muted mt-1 text-sm">
        Pick one ride offer and one ride request. The score is computed by the matching
        engine. Only pairs the engine accepts can be sent, and both students must accept.
      </p>
      <form
        method="get"
        className="border-border bg-surface mt-4 grid gap-4 rounded-md border p-4 sm:grid-cols-2"
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="font-semibold">Student offering a ride</legend>
          <label className="block text-sm">
            <span className="text-muted">Filter by name, then press Compare</span>
            <input name="pq" defaultValue={pq} maxLength={80} className={input} />
          </label>
          <label className="block text-sm">
            <span className="text-muted">Trip</span>
            <select name="provider" defaultValue={provider} className={input}>
              <option value="">Choose…</option>
              {providers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="font-semibold">Student looking for a ride</legend>
          <label className="block text-sm">
            <span className="text-muted">Filter by name, then press Compare</span>
            <input name="sq" defaultValue={sq} maxLength={80} className={input} />
          </label>
          <label className="block text-sm">
            <span className="text-muted">Trip</span>
            <select name="seeker" defaultValue={seeker} className={input}>
              <option value="">Choose…</option>
              {seekers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="bg-brand text-brand-foreground min-h-11 rounded-md px-5 text-sm font-semibold"
          >
            Compare
          </button>
        </div>
      </form>

      {problem && (
        <p role="alert" className="text-danger mt-4 text-sm">
          {problem}
        </p>
      )}
      {preview && (
        <section
          aria-live="polite"
          className="border-border bg-surface mt-6 rounded-md border p-5"
        >
          <h2 className="text-lg font-semibold">
            {preview.provider.name} and {preview.seeker.name}
          </h2>
          {preview.result.match ? (
            <>
              <p className="mt-2 text-3xl font-bold">
                {preview.result.score}% compatible
              </p>
              <ul className="mt-3 flex flex-col gap-1 text-sm">
                {preview.result.explanation.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              {preview.result.summary.length > 0 && (
                <ul className="text-muted mt-3 flex flex-col gap-1 text-sm">
                  {preview.result.summary.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              )}
              <div className="mt-4">
                {preview.existingStatus ? (
                  <p className="text-sm">
                    A request already exists for these two (
                    {preview.existingStatus.toLowerCase().replace("_", " ")}), so it
                    cannot be sent again.
                  </p>
                ) : (
                  <SendPairButton
                    providerTripId={preview.providerTripId}
                    seekerTripId={preview.seekerTripId}
                  />
                )}
              </div>
            </>
          ) : (
            <p className="text-danger mt-2 text-sm">
              These two cannot be matched: {preview.result.reason}
            </p>
          )}
        </section>
      )}
    </>
  );
}
