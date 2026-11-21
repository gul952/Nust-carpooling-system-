import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AvailabilityToggle } from "@/components/AvailabilityToggle";
import { ModePicker } from "@/components/ModePicker";
import { MotionChoice } from "@/components/stage/MotionChoice";
import { PageHeader } from "@/components/ui";
import { DEPARTMENTS } from "@/config/departments";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import type { Mode } from "@/lib/profile/labels";
import { DetailsForm } from "./DetailsForm";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-7 sm:px-8">
      <PageHeader title="Your profile" />
      <Suspense
        fallback={
          <div
            aria-busy="true"
            aria-label="Loading your profile"
            className="bg-border/60 mt-8 h-96 animate-pulse rounded-md"
          />
        }
      >
        <ProfileContent />
      </Suspense>
    </main>
  );
}

async function ProfileContent() {
  const student = await getCurrentStudent();
  if (!student) redirect("/login");

  return (
    <div className="mt-6 flex flex-col gap-6">
      <section
        aria-labelledby="identity"
        className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-5"
      >
        <h2 id="identity" className="text-xl font-semibold">
          Identity
        </h2>
        <dl className="divide-border mt-3 divide-y text-sm">
          <Row label="NUST email" value={`${student.email}`} note="Verified" />
          <Row label="Gender" value={student.gender === "MALE" ? "Male" : "Female"} />
        </dl>
        <p className="text-muted mt-3 text-xs">
          Your email and gender can&apos;t be edited here. Gender decides who you can be
          matched with. If either is wrong, contact the administrator.
        </p>
      </section>

      <section
        aria-labelledby="details"
        className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-5"
      >
        <h2 id="details" className="text-xl font-semibold">
          Your details
        </h2>
        <p className="text-muted mt-1 mb-4 text-sm">
          Shown on your anonymous card: department, batch and degree.
        </p>
        <DetailsForm
          departments={DEPARTMENTS}
          email={student.email}
          initial={{
            name: student.name,
            departmentCode: student.departmentCode,
            batch: String(student.batch),
            degreeLevel: student.degreeLevel,
          }}
        />
      </section>

      <section
        aria-labelledby="availability"
        className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-5"
      >
        <h2 id="availability" className="sr-only">
          Availability
        </h2>
        <AvailabilityToggle initialActive={student.accountStatus === "ACTIVE"} />
      </section>

      <section
        id="looking-for"
        aria-labelledby="looking"
        className="border-border bg-surface border-t-brand scroll-mt-24 rounded-md border border-t-4 p-5"
      >
        <h2 id="looking" className="text-xl font-semibold">
          What are you looking for?
        </h2>
        <p className="text-muted mt-1 mb-4 text-sm">
          This decides which kinds of trips and matches you see. Your existing trips are
          kept.
        </p>
        <ModePicker current={(student.mode as Mode | null) ?? null} />
      </section>

      <section
        aria-labelledby="motion"
        className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-5"
      >
        <h2 id="motion" className="text-xl font-semibold">
          Map animation
        </h2>
        <p className="text-muted mt-1 mb-4 text-sm">
          The car driving between stops on the campus map. This is saved on this device
          and browser.
        </p>
        <MotionChoice />
      </section>
    </div>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">
        {value}
        {note && <span className="text-success ml-2 text-xs font-normal">{note}</span>}
      </dd>
    </div>
  );
}
