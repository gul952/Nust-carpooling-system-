import { connection } from "next/server";
import { apiGet } from "@/lib/auth/http";
import { enforce } from "@/lib/auth/rate-guard";
import { getDb } from "@/lib/db";
import { checkDatabase } from "@/lib/health";
import { RULES, clientIp } from "@/lib/rate-limit";

/**
 * GET /api/health: is the site up, can it reach its database, and are the tables there?
 * Answers 503 when the database is unreachable or empty (for example when DATABASE_URL points at
 * the wrong Neon project, bug 3). It never shows a host name, user or connection string.
 * Rate limited per address like every other route (the limiter lets requests through if its
 * table is down, so the check still answers 503 instead of failing).
 */
export const GET = apiGet(async (request) => {
  await connection(); // always answer at request time, never from a build-time copy
  const db = getDb();
  await enforce(db, RULES.openIp, clientIp(request));
  const database = await checkDatabase(db);
  const ok = database.status === "ok";
  return Response.json(
    { status: ok ? "ok" : "degraded", service: "nust-carpool", database },
    { status: ok ? 200 : 503 },
  );
});
