import Link from "next/link";
import { APP_NAME } from "@/config/app";

/** The logo mark and name, used in every header. */
export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="flex shrink-0 items-center gap-2.5 font-serif text-xl font-bold text-white"
    >
      <svg width="28" height="28" viewBox="0 0 48 48" aria-hidden>
        <rect width="48" height="48" rx="3" fill="#0A2A44" />
        <rect x="3" y="3" width="42" height="42" fill="none" stroke="#D9A93A" />
        <path d="M12 35H22V20H36" fill="none" stroke="#F5F2EA" strokeWidth="3" />
        <circle cx="12" cy="35" r="4" fill="#D9A93A" />
        <circle cx="36" cy="20" r="4" fill="#F5F2EA" />
      </svg>
      <span className="hidden sm:inline">{APP_NAME}</span>
      <span className="sr-only sm:hidden">{APP_NAME}</span>
    </Link>
  );
}
