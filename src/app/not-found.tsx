import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold tracking-tight">We could not find that page</h1>
      <p className="text-muted">The link may be old, or the page may not exist.</p>
      <Link
        href="/"
        className="bg-brand text-brand-foreground inline-flex min-h-11 items-center rounded-md px-5 text-sm font-semibold"
      >
        Go to the home page
      </Link>
    </main>
  );
}
