import Link from "next/link";
import { APP_NAME } from "@/config/app";

const linkBase =
  "inline-flex min-h-11 items-center justify-center rounded-md px-5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-brand text-4xl font-bold tracking-tight">{APP_NAME}</h1>
      <p className="text-muted text-lg">Find students travelling your way.</p>
      <div className="flex gap-3">
        <Link
          href="/register"
          className={`${linkBase} bg-brand text-brand-foreground hover:opacity-90`}
        >
          Get started
        </Link>
        <Link
          href="/login"
          className={`${linkBase} border-border bg-surface hover:bg-background border`}
        >
          Log in
        </Link>
      </div>
    </main>
  );
}
