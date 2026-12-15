import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";

/** "Log in" and "Register". With `placeholder` they are an invisible stand-in that only keeps the space. */
export function SignedOutLinks({ placeholder = false }: { placeholder?: boolean }) {
  if (placeholder)
    return (
      <span aria-hidden className="invisible flex items-center gap-2">
        <span className="header-btn">Log in</span>
        <span className="inline-flex min-h-9 items-center px-3 text-xs font-bold">
          Register
        </span>
      </span>
    );
  return (
    <>
      <Link href="/login" className="header-btn">
        Log in
      </Link>
      <Link
        href="/register"
        className="bg-accent text-night inline-flex min-h-9 items-center rounded-[3px] px-3 text-xs font-bold whitespace-nowrap hover:brightness-95"
      >
        Register
      </Link>
    </>
  );
}

/** The account buttons of the public header: what a signed-in student sees, or Log in / Register. */
export function AccountLinks({ signedIn }: { signedIn: boolean }) {
  if (!signedIn) return <SignedOutLinks />;
  return (
    <>
      <Link href="/dashboard" className="header-btn">
        Dashboard
      </Link>
      <LogoutButton />
    </>
  );
}
