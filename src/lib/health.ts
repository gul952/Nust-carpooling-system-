import type { PrismaClient } from "@/generated/prisma/client";

export type DatabaseHealth =
  | { status: "ok"; migrations: number | null; latestMigration: string | null }
  | { status: "no_tables" | "unreachable" };

/**
 * Checks the database the site is really connected to. "no_tables" means the connection works but
 * the app's tables are missing, which is what happens when the site and the migrations point at
 * different databases. Only counts and a migration folder name are returned, never connection details.
 */
export async function checkDatabase(db: PrismaClient): Promise<DatabaseHealth> {
  try {
    const [{ exists }] = await db.$queryRaw<{ exists: boolean }[]>`
      SELECT to_regclass('public."Student"') IS NOT NULL AS "exists"`;
    if (!exists) return { status: "no_tables" };
  } catch {
    return { status: "unreachable" };
  }
  try {
    const rows = await db.$queryRaw<{ n: bigint; latest: string | null }[]>`
      SELECT count(*) AS n, max(migration_name) AS latest
      FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    return {
      status: "ok",
      migrations: Number(rows[0].n),
      latestMigration: rows[0].latest,
    };
  } catch {
    // Tables exist but were created without Prisma's migration history (as in the test database).
    return { status: "ok", migrations: null, latestMigration: null };
  }
}
