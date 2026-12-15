import { apiRoute, jsonOk } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { enforce } from "@/lib/auth/rate-guard";
import { deleteSession } from "@/lib/auth/service";
import { clearSessionCookie, getSessionToken } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { RULES, clientIp } from "@/lib/rate-limit";

export const POST = apiRoute(async (request) => {
  await enforce(getDb(), RULES.openIp, clientIp(request));
  const token = await getSessionToken();
  if (token) await deleteSession(getAuthDeps(), token);
  await clearSessionCookie();
  return jsonOk();
});
