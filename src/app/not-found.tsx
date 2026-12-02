import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { Sheet } from "@/components/stage/Sheet";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <PublicHeader />
      <Sheet>
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <h1 className="text-3xl font-semibold tracking-tight">
            We could not find that page
          </h1>
          <p className="text-muted">The link may be old, or the page may not exist.</p>
          <Link href="/" className={buttonClass("primary", "px-5")}>
            Go to the home page
          </Link>
        </main>
      </Sheet>
    </>
  );
}
