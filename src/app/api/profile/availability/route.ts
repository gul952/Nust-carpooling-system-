import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { setAvailability } from "@/lib/profile/service";
import { availabilitySchema } from "@/lib/profile/validation";

export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  await enforce(getDb(), RULES.studentWrite, student.id);
  const { status } = await parseBody(request, availabilitySchema);
  await setAvailability(getDb(), student.id, status);
  return jsonOk({ status });
});
