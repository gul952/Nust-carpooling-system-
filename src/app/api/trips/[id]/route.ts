import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { tripInputSchema } from "@/lib/trips/schedule";
import { deleteTrip, updateTrip } from "@/lib/trips/service";

export const PUT = apiRoute(async (request, ctx: RouteContext<"/api/trips/[id]">) => {
  const student = await requireCurrentStudent();
  const { id } = await ctx.params;
  const input = await parseBody(request, tripInputSchema);
  await updateTrip(getDb(), student, id, input);
  return jsonOk();
});

export const DELETE = apiRoute(async (_request, ctx: RouteContext<"/api/trips/[id]">) => {
  const student = await requireCurrentStudent();
  const { id } = await ctx.params;
  await deleteTrip(getDb(), student.id, id);
  return jsonOk();
});
