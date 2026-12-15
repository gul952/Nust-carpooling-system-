import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { checkDatabase } from "@/lib/health";

/**
 * GET /api/health: is the site up, can it reach its database, and are the tables there?
 * Answers 503 when the database is unreachable or empty (for example when DATABASE_URL points at
 * the wrong Neon project, bug 3). It never shows a host name, user or connection string.
 */
export async function GET() {
  await connection(); // always answer at request time, never from a build-time copy
  const database = await checkDatabase(getDb());
  const ok = database.status === "ok";
  return Response.json(
    { status: ok ? "ok" : "degraded", service: "nust-carpool", database },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
