import Link from "next/link";
import { APP_NAME } from "@/config/app";
import { LogoutButton } from "@/components/LogoutButton";

const link =
  "rounded-md px-3 py-2 text-sm font-medium hover:bg-background focus-visible:outline-2 focus-visible:outline-brand";

export function AppHeader() {
  return (
    <header className="border-border bg-surface border-b">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-6 py-2">
        <Link href="/dashboard" className="text-brand font-bold tracking-tight">
          {APP_NAME}
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          <Link href="/dashboard" className={link}>
            Dashboard
          </Link>
          <Link href="/matches" className={link}>
            Matches
          </Link>
          <Link href="/requests" className={link}>
            Requests
          </Link>
          <Link href="/trips" className={link}>
            My trips
          </Link>
          <Link href="/profile" className={link}>
            Profile
          </Link>
          <LogoutButton />
        </nav>
      </div>
    </header>
  );
}
