import { apiGet, jsonOk } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { listMyMatches } from "@/lib/matching/reveal";

/** GET /api/requests: the signed-in student's own requests and matches (profiles only once both accepted). */
export const GET = apiGet(async () => {
  const student = await requireCurrentStudent();
  return jsonOk({ items: await listMyMatches(getDb(), student.id) });
});
