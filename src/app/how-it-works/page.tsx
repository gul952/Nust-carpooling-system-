import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { Sheet } from "@/components/stage/Sheet";
import { Disclosure, buttonClass } from "@/components/ui";
import { GUIDE_FAQ, GUIDE_STEPS } from "./guide-content";
import sizes from "./images.json";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "A step-by-step guide to NUST Carpool, from creating an account to your first carpool.",
};

const size = (image: string) =>
  (sizes as Record<string, { w: number; h: number }>)[image];

export default function HowItWorksPage() {
  return (
    <>
      <PublicHeader />
      <Sheet>
        <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-8 sm:px-8 md:py-10">
          <p className="eyebrow">Step by step</p>
          <h1 className="mt-2 text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl">
            How NUST Carpool works
          </h1>
          <p className="text-muted mt-4 max-w-2xl text-base">
            From creating an account to your first carpool takes about ten minutes. Every
            picture below is a real page of the site. The numbers on a picture match the
            numbered notes next to it.
          </p>

          <nav aria-label="Steps" className="mt-6">
            <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {GUIDE_STEPS.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="text-brand underline underline-offset-2"
                  >
                    {i + 1}. {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="mt-10 flex flex-col gap-12">
            {GUIDE_STEPS.map((step, i) => (
              <section key={step.id} id={step.id} className="scroll-mt-24">
                <h2 className="text-2xl font-semibold">
                  <span className="text-accent-text mr-2">Step {i + 1}</span>
                  {step.title}
                </h2>
                <p className="text-muted mt-1 max-w-2xl">{step.intro}</p>

                <div className="mt-4 flex flex-col gap-8">
                  {step.shots.map((shot) => {
                    const dim = size(shot.image);
                    return (
                      <figure key={shot.image} className="flex flex-col gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element -- fixed screenshots of the site, no optimisation needed */}
                        <img
                          src={`/guide/${shot.image}.png`}
                          alt={shot.alt}
                          width={dim?.w}
                          height={dim?.h}
                          loading="lazy"
                          className="border-border h-auto w-full rounded-md border shadow-sm"
                        />
                        <figcaption>
                          <ol className="flex flex-col gap-2 text-sm">
                            {shot.notes.map((n, k) => (
                              <li key={n} className="flex gap-3">
                                <span
                                  aria-hidden="true"
                                  className="bg-brand text-brand-foreground mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                                >
                                  {k + 1}
                                </span>
                                <span>
                                  <span className="sr-only">Marker {k + 1}: </span>
                                  {n}
                                </span>
                              </li>
                            ))}
                          </ol>
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>

                {step.tip && (
                  <p className="bg-tint border-brand mt-4 rounded-sm border-l-4 px-4 py-3 text-sm">
                    <span className="font-semibold">Good to know: </span>
                    {step.tip}
                  </p>
                )}
              </section>
            ))}
          </div>

          <section aria-labelledby="faq" className="mt-14">
            <h2 id="faq" className="text-2xl font-semibold">
              Common questions
            </h2>
            <div className="mt-3 flex flex-col">
              {GUIDE_FAQ.map((f) => (
                <Disclosure key={f.q} summary={f.q} className="border-border border-b">
                  <p className="text-muted pb-3 text-sm">{f.a}</p>
                </Disclosure>
              ))}
            </div>
          </section>

          <div className="mt-12 flex flex-wrap gap-3">
            <Link href="/register" className={buttonClass("primary", "px-6")}>
              Get started
            </Link>
            <Link href="/login" className={buttonClass("secondary", "px-6")}>
              Log in
            </Link>
          </div>
        </main>
      </Sheet>
    </>
  );
}
