import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { setNotifyNewMatches } from "@/lib/profile/prefs-db";
import { notificationsSchema } from "@/lib/profile/validation";

/** POST /api/profile/notifications: opt in or out of the "new strong match" email. */
export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  await enforce(getDb(), RULES.studentWrite, student.id);
  const { notify } = await parseBody(request, notificationsSchema);
  await setNotifyNewMatches(getDb(), student.id, notify);
  return jsonOk({ notify });
});
