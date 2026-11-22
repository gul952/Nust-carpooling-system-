import type { ReactNode } from "react";
import { PublicHeader } from "@/components/PublicHeader";
import { Sheet } from "@/components/stage/Sheet";

/** The frame around log in, register, verify and the password pages: just the form, in a card. */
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
      <Sheet compact>
        <main className="mx-auto w-full max-w-md flex-1 px-6 py-8 sm:px-8 sm:py-10">
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="text-muted mt-1.5 text-sm">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </main>
      </Sheet>
    </>
  );
}
