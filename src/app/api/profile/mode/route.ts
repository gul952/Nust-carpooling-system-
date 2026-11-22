import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { setMode } from "@/lib/profile/service";
import { modeSchema } from "@/lib/profile/validation";

export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  const { mode } = await parseBody(request, modeSchema);
  const result = await setMode(getDb(), student.id, mode);
  return jsonOk(result);
});
