/**
 * Starts everything the browser tests need, in one process, and keeps it running until stopped:
 *
 *   1. an in-memory Postgres (PGlite) with every migration applied, reachable on a local port,
 *   2. the real reference data (departments and places) through the project's own prisma/seed.ts,
 *   3. the test accounts from docs/test-accounts/seed.sql,
 *   4. the production build of the site (`next build`, skipped with E2E_SKIP_BUILD=1) and `next start`.
 *
 * Playwright launches this through `webServer` in playwright.config.ts. Nothing here touches a real
 * database: the connection strings below point only at the in-memory one.
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const PORT = Number(process.env.E2E_PORT ?? 3210);
const DB_PORT = Number(process.env.E2E_DB_PORT ?? 55434);
const DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/postgres`;

const env = {
  ...process.env,
  DATABASE_URL,
  DIRECT_URL: DATABASE_URL,
  AUTH_SECRET: process.env.AUTH_SECRET ?? randomBytes(32).toString("base64"),
  NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
  // No mail is ever sent from the browser tests.
  SMTP_HOST: "",
  SMTP_USER: "",
  SMTP_PASS: "",
  ADMIN_EMAILS: "",
  NEXT_TELEMETRY_DISABLED: "1",
};

// The site gets one database connection (see the file for why). Only `next start` loads it.
const serverEnv = {
  ...env,
  NODE_OPTIONS: [
    process.env.NODE_OPTIONS,
    `--require ${JSON.stringify(path.resolve(import.meta.dirname, "e2e-single-connection.cjs"))}`,
  ]
    .filter(Boolean)
    .join(" "),
};

const children: ChildProcess[] = [];
function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: "inherit", shell: false });
    children.push(child);
    child.on("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${cmd} ${args.join(" ")} exited with ${code}`)),
    );
  });
}

async function main() {
  const pg = new PGlite();
  const migrations = path.join(root, "prisma/migrations");
  for (const dir of readdirSync(migrations, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()) {
    await pg.exec(readFileSync(path.join(migrations, dir, "migration.sql"), "utf8"));
  }
  const db = new PGLiteSocketServer({
    db: pg,
    port: DB_PORT,
    host: "127.0.0.1",
    // The site's own pool can hold 10 connections, and the tests open one more to reset the data,
    // so leave plenty of room: the server drops any connection past this limit.
    maxConnections: 50,
  });
  await db.start();
  console.log(`[e2e] in-memory database ready on port ${DB_PORT}`);

  await run("npx", ["tsx", "prisma/seed.ts"]);
  await pg.exec(readFileSync(path.join(root, "docs/test-accounts/seed.sql"), "utf8"));
  console.log("[e2e] reference data and test accounts loaded");

  if (!process.env.E2E_SKIP_BUILD) await run("npx", ["next", "build"]);
  const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
    cwd: root,
    env: serverEnv,
    stdio: "inherit",
  });
  children.push(server);

  const stop = async () => {
    for (const c of children) if (!c.killed) c.kill("SIGTERM");
    await db.stop();
    await pg.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  server.on("exit", stop);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
