import { cache } from "react";
import { cookies } from "next/headers";
import { SESSION_DAYS, getStudentBySessionToken } from "@/lib/auth/service";
import { getAuthDeps } from "@/lib/auth/deps";
import { AuthHttpError } from "@/lib/auth/http";

export const SESSION_COOKIE = "nc_session";

export async function setSessionCookie(token: string, expiresAt: Date) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSessionToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

/** The signed-in, verified student for this request (or null). Cached per request. */
export const getCurrentStudent = cache(async () => {
  const token = await getSessionToken();
  if (!token) return null;
  return getStudentBySessionToken(getAuthDeps(), token);
});

export type CurrentStudent = NonNullable<Awaited<ReturnType<typeof getCurrentStudent>>>;

/** For route handlers: the signed-in student, or a 401. */
export async function requireCurrentStudent() {
  const student = await getCurrentStudent();
  if (!student) throw new AuthHttpError(401, "UNAUTHENTICATED", "Please log in.");
  return student;
}

/**
 * For admin route handlers: 401 when signed out, 403 when signed in but not an administrator.
 * Checked before the request body is read, so a student never learns anything about admin input.
 * (Every admin service function checks the role again.)
 */
export async function requireAdmin() {
  const student = await requireCurrentStudent();
  if (student.role !== "ADMIN")
    throw new AuthHttpError(403, "FORBIDDEN", "Administrators only.");
  return student;
}
