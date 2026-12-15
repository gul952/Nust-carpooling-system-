import { apiGet, jsonOk } from "@/lib/auth/http";
import { requireCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { enforce } from "@/lib/auth/rate-guard";
import { RULES } from "@/lib/rate-limit";
import { getNavCounts } from "@/lib/nav/counts";
import type { Mode } from "@/lib/profile/labels";

/** GET /api/nav/counts: the menu's unread numbers (requests to answer, new matches). */
export const GET = apiGet(async () => {
  const student = await requireCurrentStudent();
  await enforce(getDb(), RULES.navCounts, student.id);
  return jsonOk(
    await getNavCounts(getDb(), { id: student.id, mode: student.mode as Mode | null }),
  );
});
