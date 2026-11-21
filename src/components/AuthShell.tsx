import type { ReactNode } from "react";
import { PublicHeader } from "@/components/PublicHeader";
import { Sheet } from "@/components/stage/Sheet";

const FACTS = [
  ["Verified NUST email", "Only students with a NUST email can join."],
  [
    "Private until both accept",
    "Names, emails and fares stay hidden until you both say yes.",
  ],
  ["Commutes and events", "Regular weekly trips and one-off event trips."],
];

/** The frame around log in, register, verify and the password pages. */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <>
      <PublicHeader />
      <Sheet>
        <main className="mx-auto grid w-full max-w-4xl flex-1 gap-8 px-5 py-8 sm:px-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-12 md:py-12">
          <div className="md:order-2">
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="text-muted mt-1.5 text-sm">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          <aside className="md:order-1">
            <p className="eyebrow">NUST Carpool</p>
            <p className="text-brand mt-1 font-serif text-2xl leading-snug font-semibold">
              Find students travelling your way.
            </p>
            <ul className="mt-5 flex flex-col gap-3">
              {FACTS.map(([head, body]) => (
                <li
                  key={head}
                  className="bg-tint border-brand rounded-sm border-l-4 px-4 py-3 text-sm"
                >
                  <span className="font-semibold">{head}</span>
                  <br />
                  <span className="text-foreground/80">{body}</span>
                </li>
              ))}
            </ul>
          </aside>
        </main>
      </Sheet>
    </>
  );
}
