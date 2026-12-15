import { Suspense } from "react";
import { AccountLinks, SignedOutLinks } from "@/components/AccountLinks";
import { PublicHeaderFrame } from "@/components/PublicHeaderFrame";
import { getCurrentStudent } from "@/lib/auth/session-cookie";

/**
 * Header for the public pages (home, how it works, log in, register, password pages, 404).
 *
 * These pages are open to everyone, but a signed-in student who visits them (for example by
 * clicking "Welcome" in the route menu) must still SEE that they are signed in. So the right-hand
 * buttons depend on the session: "Dashboard" and "Log out" when signed in, "Log in" and "Register"
 * when not. The session is read at request time, behind Suspense; until it arrives an invisible
 * copy of the buttons holds their space, so nobody sees the wrong buttons flash.
 */
export function PublicHeader() {
  return (
    <PublicHeaderFrame>
      <Suspense fallback={<SignedOutLinks placeholder />}>
        <SessionLinks />
      </Suspense>
    </PublicHeaderFrame>
  );
}

async function SessionLinks() {
  const student = await getCurrentStudent();
  return <AccountLinks signedIn={student !== null} />;
}
