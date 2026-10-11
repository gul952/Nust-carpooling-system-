import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { locationsInputSchema } from "@/lib/trips/locations";
import { setTripLocations } from "@/lib/trips/service";

export const PUT = apiRoute(
  async (request, ctx: RouteContext<"/api/trips/[id]/locations">) => {
    const student = await requireCurrentStudent();
    const { id } = await ctx.params;
    const input = await parseBody(request, locationsInputSchema);
    await setTripLocations(getDb(), student.id, id, input);
    return jsonOk();
  },
);
