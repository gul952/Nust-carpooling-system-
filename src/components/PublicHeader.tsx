import Link from "next/link";
import { Brand } from "@/components/Brand";
import { MotionToggle } from "@/components/stage/MotionToggle";

/** Header for pages that do not need a sign-in: home, log in, register and password pages. */
export function PublicHeader() {
  return (
    <header className="site-header">
      <Brand href="/" />
      <nav aria-label="Main" className="ml-auto flex items-center gap-2">
        <Link
          href="/#how-it-works"
          className="hidden rounded px-3 py-2 text-sm font-medium text-white hover:underline md:inline-block"
        >
          How it works
        </Link>
        <Link href="/login" className="header-btn">
          Log in
        </Link>
        <Link
          href="/register"
          className="bg-accent text-night inline-flex min-h-9 items-center rounded-[3px] px-3 text-xs font-bold whitespace-nowrap hover:brightness-95"
        >
          Register
        </Link>
        <MotionToggle />
      </nav>
    </header>
  );
}
