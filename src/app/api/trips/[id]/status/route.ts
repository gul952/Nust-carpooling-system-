import { z } from "zod";
import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { alertStrongMatchesAfter } from "@/lib/notify-after";
import { setTripStatus } from "@/lib/trips/service";

const schema = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) });

export const POST = apiRoute(
  async (request, ctx: RouteContext<"/api/trips/[id]/status">) => {
    const student = await requireCurrentStudent();
    await enforce(getDb(), RULES.studentWrite, student.id);
    const { id } = await ctx.params;
    const { status } = await parseBody(request, schema);
    await setTripStatus(getDb(), student.id, id, status);
    if (status === "ACTIVE") alertStrongMatchesAfter(student.id, id);
    return jsonOk({ status });
  },
);
