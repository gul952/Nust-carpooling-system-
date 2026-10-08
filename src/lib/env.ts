import { z } from "zod";

/**
 * Central environment validation. Variables are optional in Part 0 so the
 * app builds before the database and email are configured. Later parts call
 * `requireEnv()` for the keys they need, which fails loudly and early.
 */
const schema = z.object({
  DATABASE_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET must be at least 32 characters")
    .optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  ADMIN_EMAILS: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  // Treat empty strings (as in .env.example) as unset.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, v]) => v !== undefined && v !== ""),
  );
  return schema.parse(cleaned);
}

export function requireEnv<K extends keyof Env>(
  keys: K[],
  source: Record<string, string | undefined> = process.env,
): { [P in K]-?: NonNullable<Env[P]> } {
  const env = parseEnv(source);
  const missing = keys.filter((k) => env[k] === undefined);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
  // Safe: every requested key was verified present above.
  return env as unknown as { [P in K]-?: NonNullable<Env[P]> };
}

export function getAdminEmails(
  source: Record<string, string | undefined> = process.env,
): string[] {
  const raw = parseEnv(source).ADMIN_EMAILS ?? "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}
