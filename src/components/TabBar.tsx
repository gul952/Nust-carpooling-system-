"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavBadge } from "@/components/nav/NavBadge";

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const TABS = [
  {
    href: "/dashboard",
    tour: "step-dashboard",
    label: "Home",
    icon: (
      <path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" {...stroke} />
    ),
  },
  {
    href: "/trips",
    tour: "step-trips",
    label: "Trips",
    icon: (
      <>
        <circle cx="6" cy="18" r="2.2" {...stroke} />
        <circle cx="18" cy="6" r="2.2" {...stroke} />
        <path d="M6 15.8V12a3 3 0 0 1 3-3h6a3 3 0 0 0 3-3" {...stroke} />
      </>
    ),
  },
  {
    href: "/matches",
    tour: "step-matches",
    label: "Matches",
    badge: "matches" as const,
    icon: (
      <>
        <circle cx="9" cy="9" r="3" {...stroke} />
        <path d="M3.5 19a5.5 5.5 0 0 1 11 0" {...stroke} />
        <path d="M16 6.5a3 3 0 0 1 0 5.5M17.5 14.2A5.5 5.5 0 0 1 20.5 19" {...stroke} />
      </>
    ),
  },
  {
    href: "/requests",
    tour: "step-requests",
    label: "Requests",
    badge: "requests" as const,
    icon: (
      <>
        <path d="M4 13h4l1.5 3h5L16 13h4" {...stroke} />
        <path d="M5.5 5h13L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z" {...stroke} />
      </>
    ),
  },
  {
    href: "/profile",
    tour: "step-account",
    label: "Profile",
    icon: (
      <>
        <circle cx="12" cy="8.5" r="3.5" {...stroke} />
        <path d="M5 20a7 7 0 0 1 14 0" {...stroke} />
      </>
    ),
  },
];

/** Five thumb-reach tabs at the bottom of the screen on phones. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="tabbar" data-tour="steps">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          data-tour={t.tour}
          aria-current={pathname.startsWith(t.href) ? "page" : undefined}
        >
          <span className="relative">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
              {t.icon}
            </svg>
            {"badge" in t && t.badge && (
              <NavBadge kind={t.badge} className="absolute -top-1.5 -right-2.5" />
            )}
          </span>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
