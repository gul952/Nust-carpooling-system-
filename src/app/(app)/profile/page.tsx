import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AvailabilityToggle } from "@/components/AvailabilityToggle";
import { ModePicker } from "@/components/ModePicker";
import { NotifyToggle } from "@/components/NotifyToggle";
import { RankingForm } from "@/components/RankingForm";
import { HashOpen } from "@/components/HashOpen";
import { MotionChoice } from "@/components/stage/MotionChoice";
import { Disclosure, PageHeader } from "@/components/ui";
import { DEPARTMENTS } from "@/config/departments";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { isValidRanking } from "@/lib/matching/priorities";
import { MODE_LABEL, type Mode } from "@/lib/profile/labels";
import { getPrefs } from "@/lib/profile/prefs-db";
import { getModeImpact } from "@/lib/profile/service";
import { DetailsForm } from "./DetailsForm";
import { TourButton } from "@/components/journey/TourButton";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 sm:px-8">
      <PageHeader title="Your profile" action={<TourButton />} />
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
  const mode = (student.mode as Mode | null) ?? null;
  const impact = await getModeImpact(getDb(), student.id);
  const prefs = await getPrefs(getDb(), student.id);

  return (
    <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-6">
      <HashOpen />

      <div className="flex flex-col gap-4">
        <section
          aria-labelledby="identity"
          className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-4 sm:p-5"
        >
          <h2 id="identity" className="sr-only">
            Identity
          </h2>
          <dl className="divide-border divide-y text-sm">
            <Row label="Name" value={student.name} />
            <Row label="NUST email" value={`${student.email}`} note="Verified" />
            <Row label="Gender" value={student.gender === "MALE" ? "Male" : "Female"} />
          </dl>
          <p className="text-muted mt-3 text-xs">
            Your email and gender can&apos;t be edited here. Gender decides who you can be
            matched with. If either is wrong, contact the administrator.
          </p>
        </section>

        <section
          aria-labelledby="availability"
          className="border-border bg-surface border-t-brand rounded-md border border-t-4 p-4 sm:p-5"
        >
          <h2 id="availability" className="sr-only">
            Availability
          </h2>
          <AvailabilityToggle initialActive={student.accountStatus === "ACTIVE"} />
        </section>
      </div>

      <div className="flex flex-col gap-4">
        <Section
          id="looking-for"
          title="What are you looking for?"
          hint={mode ? MODE_LABEL[mode] : "Not chosen yet"}
        >
          <p className="text-muted mb-3 text-sm">
            This decides which kinds of trips and matches you see. Your existing trips are
            kept.
          </p>
          <ModePicker current={mode} impact={impact} />
        </Section>

        <Section
          id="priorities"
          title="What matters most"
          hint="Puts your match percentages in your order"
        >
          <p className="text-muted mb-3 text-sm">
            Put these in order, most important first. The percentage you see for a match
            uses your order together with the other student&apos;s.
          </p>
          <RankingForm
            initial={isValidRanking(prefs.priorities) ? prefs.priorities : null}
          />
        </Section>

        <Section
          id="alerts"
          title="Email alerts"
          hint="Strong new matches, off by default"
        >
          <NotifyToggle initial={prefs.notifyNewMatches} />
        </Section>

        <Section id="details" title="Your details" hint="Department, batch and degree">
          <p className="text-muted mb-3 text-sm">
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
        </Section>

        <Section id="motion" title="Map animation" hint="The car driving between stops">
          <p className="text-muted mb-3 text-sm">
            The car driving between stops on the campus map. This is saved to your
            account, so it follows you to your other devices. Off shows a plain website
            with no map.
          </p>
          <MotionChoice />
        </Section>
      </div>
    </div>
  );
}

/** A profile section that opens and closes, so the page is short until you need a part of it. */
function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-border bg-surface border-t-brand rounded-md border border-t-4 px-4 py-1 sm:px-5">
      <Disclosure
        id={id}
        summary={<span className="text-xl">{title}</span>}
        hint={hint}
        className="scroll-mt-24 open:pb-3"
      >
        {children}
      </Disclosure>
    </div>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium break-all">
        {value}
        {note && <span className="text-success block text-xs font-normal">{note}</span>}
      </dd>
    </div>
  );
}
