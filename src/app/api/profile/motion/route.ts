import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { setMotion } from "@/lib/profile/service";
import { motionSchema } from "@/lib/profile/validation";

/** POST /api/profile/motion: save the map animation choice (on or off) to the account. */
export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  const { motion } = await parseBody(request, motionSchema);
  return jsonOk(await setMotion(getDb(), student.id, motion === "on"));
});
