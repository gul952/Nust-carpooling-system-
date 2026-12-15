import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { verifyEmail } from "@/lib/auth/service";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { verifySchema } from "@/lib/auth/validation";
import { enforce } from "@/lib/auth/rate-guard";
import { getDb } from "@/lib/db";
import { RULES, clientIp } from "@/lib/rate-limit";

export const POST = apiRoute(async (request) => {
  // Count the address first, so even malformed requests are limited.
  await enforce(getDb(), RULES.verify, clientIp(request));
  const input = await parseBody(request, verifySchema);
  const { token, expiresAt } = await verifyEmail(getAuthDeps(), input);
  await setSessionCookie(token, expiresAt);
  return jsonOk();
});
