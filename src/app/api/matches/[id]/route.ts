import { z } from "zod";
import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { cancelMatch, confirmMatch, respondToMatch } from "@/lib/matching/requests";
import { enforce } from "@/lib/auth/rate-guard";
import { createDeferredNotifier } from "@/lib/notify-after";
import { RULES } from "@/lib/rate-limit";

const schema = z.object({ action: z.enum(["ACCEPT", "DECLINE", "CONFIRM", "CANCEL"]) });

/** POST /api/matches/[id]: answer, confirm or cancel one of your own matches. */
export const POST = apiRoute(async (request, ctx: RouteContext<"/api/matches/[id]">) => {
  const student = await requireCurrentStudent();
  const { id } = await ctx.params;
  const { action } = await parseBody(request, schema);
  await enforce(getDb(), RULES.matchAction, student.id);
  const db = getDb();
  const notify = createDeferredNotifier();
  const result =
    action === "CONFIRM"
      ? await confirmMatch(db, student, id, notify)
      : action === "CANCEL"
        ? await cancelMatch(db, student, id, notify)
        : await respondToMatch(db, student, id, action, notify);
  return jsonOk(result);
});
