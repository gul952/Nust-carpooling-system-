import { z } from "zod";
import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { markMatchesSeen } from "@/lib/profile/prefs-db";

/** POST /api/matches/seen: the student has looked at Matches, so what is there stops being "new". */
export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  await parseBody(request, z.object({}).strict());
  await markMatchesSeen(getDb(), student.id, new Date());
  return jsonOk({});
});
