import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { updateProfile } from "@/lib/profile/service";
import { updateProfileSchema } from "@/lib/profile/validation";

export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  await enforce(getDb(), RULES.studentWrite, student.id);
  const input = await parseBody(request, updateProfileSchema);
  await updateProfile(getDb(), student.id, input);
  return jsonOk();
});
