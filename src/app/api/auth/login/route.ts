import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { loginStudent } from "@/lib/auth/service";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { loginSchema } from "@/lib/auth/validation";

export const POST = apiRoute(async (request) => {
  const input = await parseBody(request, loginSchema);
  const { token, expiresAt, student } = await loginStudent(getAuthDeps(), input);
  await setSessionCookie(token, expiresAt);
  return jsonOk({ role: student.role });
});
