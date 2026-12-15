import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { checkDatabase } from "@/lib/health";
import { createTestDb, type TestDb } from "../helpers/test-db";

/**
 * Bug 3 (Neon showed no tables): the health check must tell "connected to a database with our
 * tables" apart from "connected to an empty database" and "cannot connect".
 */
let tdb: TestDb;
beforeAll(async () => {
  tdb = await createTestDb();
});
afterAll(async () => {
  await tdb.close();
});

describe("database health", () => {
  it("is ok on a migrated database without Prisma's history table", async () => {
    expect(await checkDatabase(tdb.prisma)).toEqual({
      status: "ok",
      migrations: null,
      latestMigration: null,
    });
  });

  it("counts applied migrations when the history table exists", async () => {
    await tdb.exec(`CREATE TABLE "_prisma_migrations" (migration_name text, finished_at timestamptz, rolled_back_at timestamptz);
      INSERT INTO "_prisma_migrations" VALUES ('20261001_init', now(), NULL), ('20261121_motion', now(), NULL), ('broken', NULL, NULL);`);
    expect(await checkDatabase(tdb.prisma)).toEqual({
      status: "ok",
      migrations: 2,
      latestMigration: "20261121_motion",
    });
    await tdb.exec(`DROP TABLE "_prisma_migrations"`);
  });

  it("reports an empty database (the wrong Neon project) as no_tables", async () => {
    const pg = new PGlite();
    const server = new PGLiteSocketServer({ db: pg, port: 56123, host: "127.0.0.1" });
    await server.start();
    const empty = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: "postgresql://postgres:postgres@127.0.0.1:56123/postgres",
        max: 1,
      }),
    });
    try {
      expect(await checkDatabase(empty)).toEqual({ status: "no_tables" });
    } finally {
      await empty.$disconnect();
      await server.stop();
      await pg.close();
    }
  });

  it("reports a database it cannot reach as unreachable", async () => {
    const nowhere = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: "postgresql://postgres:postgres@127.0.0.1:1/postgres",
        max: 1,
        connectionTimeoutMillis: 2000,
      }),
    });
    expect(await checkDatabase(nowhere)).toEqual({ status: "unreachable" });
    await nowhere.$disconnect();
  });
});
