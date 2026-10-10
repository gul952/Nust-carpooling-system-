import { apiRoute, jsonOk } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { deleteSession } from "@/lib/auth/service";
import { clearSessionCookie, getSessionToken } from "@/lib/auth/session-cookie";

export const POST = apiRoute(async () => {
  const token = await getSessionToken();
  if (token) await deleteSession(getAuthDeps(), token);
  await clearSessionCookie();
  return jsonOk();
});
