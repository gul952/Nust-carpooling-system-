import { z } from "zod";
import { changeAccount } from "@/lib/admin/service";
import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { createDeferredNotifier } from "@/lib/notify-after";
import { RULES } from "@/lib/rate-limit";

const schema = z.object({ action: z.enum(["DEACTIVATE", "REMOVE", "RESTORE"]) });

/** POST /api/admin/students/[id]: deactivate, remove (soft) or restore a student. Administrators only. */
export const POST = apiRoute(
  async (request, ctx: RouteContext<"/api/admin/students/[id]">) => {
    const admin = await requireCurrentStudent();
    const { id } = await ctx.params;
    const { action } = await parseBody(request, schema);
    await enforce(getDb(), RULES.admin, admin.id);
    return jsonOk(
      await changeAccount(getDb(), admin, id, action, createDeferredNotifier()),
    );
  },
);
