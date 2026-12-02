import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { setPriorities } from "@/lib/profile/prefs-db";
import { prioritiesSchema } from "@/lib/profile/validation";

/** POST /api/profile/priorities: save what matters most (ranking), or [] for the default. */
export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  const { ranking } = await parseBody(request, prioritiesSchema);
  await setPriorities(getDb(), student.id, ranking);
  return jsonOk({ ranking });
});
