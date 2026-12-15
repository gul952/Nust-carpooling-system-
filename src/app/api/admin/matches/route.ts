import { z } from "zod";
import { sendAdminRequest } from "@/lib/admin/service";
import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireAdmin } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { createDeferredNotifier } from "@/lib/notify-after";
import { RULES } from "@/lib/rate-limit";

const schema = z.object({
  providerTripId: z.string().min(1).max(60),
  seekerTripId: z.string().min(1).max(60),
});

/** POST /api/admin/matches: send a pairing to BOTH students to accept. Administrators only. */
export const POST = apiRoute(async (request) => {
  const admin = await requireAdmin();
  await enforce(getDb(), RULES.admin, admin.id);
  const { providerTripId, seekerTripId } = await parseBody(request, schema);
  return jsonOk(
    await sendAdminRequest(
      getDb(),
      admin,
      providerTripId,
      seekerTripId,
      createDeferredNotifier(),
    ),
  );
});
