import { after } from "next/server";
import { getAuthDeps } from "@/lib/auth/deps";
import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { resetPassword } from "@/lib/auth/password-reset";
import { enforce } from "@/lib/auth/rate-guard";
import { resetSchema } from "@/lib/auth/validation";
import { getDb } from "@/lib/db";
import { RULES, clientIp, reset } from "@/lib/rate-limit";

/** POST /api/auth/reset: the emailed code plus a new password. Signs the student out everywhere. */
export const POST = apiRoute(async (request) => {
  // Count the address first, so even malformed requests are limited.
  await enforce(getDb(), RULES.resetIp, clientIp(request));
  const input = await parseBody(request, resetSchema);
  const db = getDb();
  const { notify } = await resetPassword(getAuthDeps(), input);
  // Someone who has just proved they own the mailbox should not stay blocked by old wrong guesses.
  await reset(db, RULES.loginEmail, input.email);
  after(notify);
  return jsonOk({});
});
