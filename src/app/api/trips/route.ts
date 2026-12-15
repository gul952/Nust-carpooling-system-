import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { tripInputSchema } from "@/lib/trips/schedule";
import { createTrip } from "@/lib/trips/service";

export const POST = apiRoute(async (request) => {
  const student = await requireCurrentStudent();
  await enforce(getDb(), RULES.studentWrite, student.id);
  const input = await parseBody(request, tripInputSchema);
  const trip = await createTrip(getDb(), student, input);
  return jsonOk({ id: trip.id }, { status: 201 });
});
