import { apiGet, jsonOk } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { listMyMatches } from "@/lib/matching/reveal";

/** GET /api/requests: the signed-in student's own requests and matches (profiles only once both accepted). */
export const GET = apiGet(async () => {
  const student = await requireCurrentStudent();
  await enforce(getDb(), RULES.matchFeed, student.id);
  return jsonOk({ items: await listMyMatches(getDb(), student.id) });
});
