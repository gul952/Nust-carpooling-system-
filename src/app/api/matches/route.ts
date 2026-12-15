import { ValidationError, apiGet, jsonOk } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { findMatchFeed } from "@/lib/matching/service";

/**
 * GET /api/matches?tripId=...  The anonymous match cards for one of the signed-in student's own trips.
 * Cards come only from `buildCard`, so they never contain names, emails, exact points or fares.
 */
export const GET = apiGet(async (request) => {
  const student = await requireCurrentStudent();
  await enforce(getDb(), RULES.matchFeed, student.id);
  const tripId = new URL(request.url).searchParams.get("tripId");
  if (!tripId) throw new ValidationError({ tripId: "Choose one of your trips." });
  const feed = await findMatchFeed(getDb(), student.id, tripId);
  return jsonOk({ feed });
});
