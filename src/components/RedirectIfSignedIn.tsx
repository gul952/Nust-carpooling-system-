import { redirect } from "next/navigation";
import { getCurrentStudent } from "@/lib/auth/session-cookie";

/**
 * Put on "Log in" and "Register" (inside Suspense): a student who is already signed in is sent to
 * their dashboard instead of being shown a form that makes them look signed out.
 */
export async function RedirectIfSignedIn() {
  if (await getCurrentStudent()) redirect("/dashboard");
  return null;
}
