import { after } from "next/server";
import { getAuthDeps } from "@/lib/auth/deps";
import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requestPasswordReset } from "@/lib/auth/password-reset";
import { enforce } from "@/lib/auth/rate-guard";
import { forgotSchema } from "@/lib/auth/validation";
import { getDb } from "@/lib/db";
import { RULES, clientIp } from "@/lib/rate-limit";

/**
 * POST /api/auth/forgot: asks for a password reset code. The answer is the same for every email
 * (account or not), and the email itself is sent after the reply, so neither the words nor the
 * timing say whether the account exists.
 */
export const POST = apiRoute(async (request) => {
  // Count the address first, so even malformed requests are limited.
  await enforce(getDb(), RULES.forgotIp, clientIp(request));
  const { email } = await parseBody(request, forgotSchema);
  const db = getDb();
  await enforce(db, RULES.forgotEmail, email);
  const { deliver } = await requestPasswordReset(getAuthDeps(), email);
  if (deliver) after(deliver);
  return jsonOk({});
});
