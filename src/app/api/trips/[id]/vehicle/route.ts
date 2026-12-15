import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { alertStrongMatchesAfter } from "@/lib/notify-after";
import { getOwnedTrip, setTripVehicleAndFare } from "@/lib/trips/service";
import { makeVehicleFareSchema } from "@/lib/trips/vehicle-fare";

export const PUT = apiRoute(
  async (request, ctx: RouteContext<"/api/trips/[id]/vehicle">) => {
    const student = await requireCurrentStudent();
    await enforce(getDb(), RULES.studentWrite, student.id);
    const { id } = await ctx.params;
    const db = getDb();
    // The rules depend on the trip's side (provider or seeker), so read the trip first.
    const trip = await getOwnedTrip(db, student.id, id);
    const input = await parseBody(request, makeVehicleFareSchema(trip.role));
    await setTripVehicleAndFare(db, student.id, id, input);
    alertStrongMatchesAfter(student.id, id);
    return jsonOk();
  },
);
