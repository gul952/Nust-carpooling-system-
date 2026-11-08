import { notFound, redirect } from "next/navigation";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import type { AdminActor } from "./service";

/** For admin pages: signed out goes to login, a student gets a plain "not found" (the area is not advertised to them). */
export async function requireAdminPage(): Promise<AdminActor> {
  const s = await getCurrentStudent();
  if (!s) redirect("/login");
  if (s.role !== "ADMIN") notFound();
  return { id: s.id, role: s.role };
}
