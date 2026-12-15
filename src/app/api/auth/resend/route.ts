import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { resendVerificationCode } from "@/lib/auth/service";
import { resendSchema } from "@/lib/auth/validation";
import { enforce } from "@/lib/auth/rate-guard";
import { getDb } from "@/lib/db";
import { RULES, clientIp } from "@/lib/rate-limit";

// Always answers ok, whether or not the email has an unverified account.
export const POST = apiRoute(async (request) => {
  // Count the address first, so even malformed requests are limited.
  await enforce(getDb(), RULES.resend, clientIp(request));
  const { email } = await parseBody(request, resendSchema);
  await resendVerificationCode(getAuthDeps(), email);
  return jsonOk();
});
