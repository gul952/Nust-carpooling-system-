import "./prisma/load-env";
import { defineConfig } from "prisma/config";

// Migrations and CLI use the DIRECT (non-pooled) connection. The running app
// uses DATABASE_URL (pooled) through the pg adapter in src/lib/db.ts.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "postgresql://placeholder",
    // Only used in CI to generate migrations (see .github/workflows/db-generate-migration.yml).
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
