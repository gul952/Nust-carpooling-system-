import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { enforce, enforcePeek } from "@/lib/auth/rate-guard";
import { AuthError, loginStudent } from "@/lib/auth/service";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { loginSchema } from "@/lib/auth/validation";
import { getDb } from "@/lib/db";
import { RULES, clientIp, hit, reset } from "@/lib/rate-limit";

/**
 * Three limits protect passwords: attempts per address, wrong passwords per address and email, and
 * wrong passwords per email from anywhere. Only WRONG passwords count against the last two, and a
 * successful login clears the pair, so a real student is not locked out by their own typos.
 */
export const POST = apiRoute(async (request) => {
  const db = getDb();
  const ip = clientIp(request);
  // Count the address first, so even malformed requests are limited.
  await enforce(db, RULES.loginIp, ip);
  const input = await parseBody(request, loginSchema);
  const email = input.email.trim().toLowerCase();
  const pair = `${ip}|${email}`;

  await enforcePeek(db, RULES.loginIpEmail, pair);
  await enforcePeek(db, RULES.loginEmail, email);

  let result;
  try {
    result = await loginStudent(getAuthDeps(), input);
  } catch (err) {
    if (err instanceof AuthError && err.code === "INVALID_CREDENTIALS") {
      await hit(db, RULES.loginIpEmail, pair);
      await hit(db, RULES.loginEmail, email);
    }
    throw err;
  }
  await reset(db, RULES.loginIpEmail, pair);
  await setSessionCookie(result.token, result.expiresAt);
  return jsonOk({ role: result.student.role });
});
