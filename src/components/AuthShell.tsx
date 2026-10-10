import Link from "next/link";
import type { ReactNode } from "react";
import { APP_NAME } from "@/config/app";

const FACTS = [
  "Only students with a NUST email can join.",
  "You stay anonymous until both of you accept a match.",
  "Regular commutes and one-off event trips.",
];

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
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="bg-brand text-brand-foreground px-6 py-8 lg:px-12 lg:py-14">
        <Link href="/" className="text-lg font-bold tracking-tight">
          {APP_NAME}
        </Link>
        <p className="mt-6 max-w-sm text-2xl leading-snug font-semibold lg:mt-24 lg:text-4xl lg:leading-tight">
          Find students travelling your way.
        </p>
        <ul className="mt-6 hidden max-w-sm flex-col gap-3 text-sm opacity-90 lg:flex">
          {FACTS.map((f) => (
            <li key={f} className="border-accent border-l-2 pl-3">
              {f}
            </li>
          ))}
        </ul>
      </aside>
      <main className="flex items-start justify-center px-6 py-10 lg:items-center lg:py-14">
        <div className="w-full max-w-md">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="text-muted mt-1.5 text-sm">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
