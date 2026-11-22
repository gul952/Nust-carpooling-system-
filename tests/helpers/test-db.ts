import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@/generated/prisma/client";

const migrationsDir = path.resolve(__dirname, "../../prisma/migrations");

export function migrationSqlFiles(): string[] {
  return readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .map((name) => readFileSync(path.join(migrationsDir, name, "migration.sql"), "utf8"));
}

export type TestDb = {
  prisma: PrismaClient;
  /** Runs plain SQL text, possibly with several statements (used for the test-account seed file). */
  exec(sql: string): Promise<void>;
  /** Remove all rows from mutable tables (keeps seeded reference data). */
  reset(): Promise<void>;
  close(): Promise<void>;
};

/**
 * Real Prisma client (pg adapter) talking to an in-memory Postgres (PGlite) over a local socket,
 * with every committed migration applied. Needs no external services.
 */
export async function createTestDb(): Promise<TestDb> {
  const pg = new PGlite();
  for (const sql of migrationSqlFiles()) await pg.exec(sql);
  await pg.exec(
    `INSERT INTO "Department" ("code","name") VALUES ('SEECS','SEECS'),('NBS','NBS'),('OTHER','Other')`,
  );

  const port = 54000 + Math.floor(Math.random() * 1000);
  const server = new PGLiteSocketServer({
    db: pg,
    port,
    host: "127.0.0.1",
    maxConnections: 4,
  });
  await server.start();

  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`,
      max: 1,
    }),
  });

  return {
    prisma,
    async exec(sql: string) {
      await pg.exec(sql);
    },
    async reset() {
      await pg.exec(`TRUNCATE "Student" CASCADE`);
      await pg.exec(`TRUNCATE "RateLimitBucket"`);
    },
    async close() {
      await prisma.$disconnect();
      await server.stop();
      await pg.close();
    },
  };
}
