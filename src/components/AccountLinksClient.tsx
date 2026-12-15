"use client";

import { useEffect, useState } from "react";
import { AccountLinks, SignedOutLinks } from "@/components/AccountLinks";

/**
 * The same account buttons for client-only pages (the error page cannot read cookies on the
 * server). Asks /api/auth/me once; shows the invisible stand-in until it knows.
 */
export function AccountLinksClient() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => live && setSignedIn(r.ok))
      .catch(() => live && setSignedIn(false));
    return () => {
      live = false;
    };
  }, []);
  if (signedIn === null) return <SignedOutLinks placeholder />;
  return <AccountLinks signedIn={signedIn} />;
}
