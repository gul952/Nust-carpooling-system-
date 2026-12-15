import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/Brand";
import { MotionToggle } from "@/components/stage/MotionToggle";

/** The public header's layout. `children` are the account buttons (they depend on the session). */
export function PublicHeaderFrame({ children }: { children: ReactNode }) {
  return (
    <header className="site-header">
      <Brand href="/" />
      <nav aria-label="Main" className="ml-auto flex items-center gap-2">
        <Link
          href="/how-it-works"
          className="hidden rounded px-3 py-2 text-sm font-medium text-white hover:underline md:inline-block"
        >
          How it works
        </Link>
        {children}
        <MotionToggle />
      </nav>
    </header>
  );
}
