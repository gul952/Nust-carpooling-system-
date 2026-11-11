import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { verifyEmail } from "@/lib/auth/service";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { verifySchema } from "@/lib/auth/validation";
import { enforce } from "@/lib/auth/rate-guard";
import { getDb } from "@/lib/db";
import { RULES, clientIp } from "@/lib/rate-limit";

export const POST = apiRoute(async (request) => {
  const input = await parseBody(request, verifySchema);
  await enforce(getDb(), RULES.verify, clientIp(request));
  const { token, expiresAt } = await verifyEmail(getAuthDeps(), input);
  await setSessionCookie(token, expiresAt);
  return jsonOk();
});
