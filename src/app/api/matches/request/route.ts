import { z } from "zod";
import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { requestMatch } from "@/lib/matching/requests";
import { enforce } from "@/lib/auth/rate-guard";
import { createDeferredNotifier } from "@/lib/notify-after";
import { RULES } from "@/lib/rate-limit";

const schema = z.object({
  tripId: z.string().min(1).max(60),
  otherTripId: z.string().min(1).max(60),
});

/** POST /api/matches/request: ask to carpool from an anonymous card. The server re-checks the pair. */
export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  const { tripId, otherTripId } = await parseBody(request, schema);
  await enforce(getDb(), RULES.matchRequest, student.id);
  const result = await requestMatch(
    getDb(),
    student,
    tripId,
    otherTripId,
    createDeferredNotifier(),
  );
  return jsonOk(result);
});
