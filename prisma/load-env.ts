import { existsSync } from "node:fs";

/**
 * Prisma 7 no longer reads env files by itself, so `prisma migrate deploy` and `npm run db:seed`
 * would not see the values in `.env.local` from the README setup. This loads `.env.local` and then
 * `.env` when they exist. Values that are already set (CI, Vercel) are never overwritten.
 */
for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  const before = { ...process.env };
  process.loadEnvFile(file);
  for (const [key, value] of Object.entries(before)) process.env[key] = value;
}
