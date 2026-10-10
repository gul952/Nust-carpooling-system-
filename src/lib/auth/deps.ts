import { getDb } from "@/lib/db";
import { getAdminEmails, requireEnv } from "@/lib/env";
import { createMailer } from "@/lib/mailer";
import type { AuthDeps } from "@/lib/auth/service";

/** Production wiring: real database, real mailer, secrets from the environment. */
export function getAuthDeps(): AuthDeps {
  const { AUTH_SECRET } = requireEnv(["AUTH_SECRET"]);
  return {
    db: getDb(),
    mailer: createMailer(),
    secret: AUTH_SECRET,
    adminEmails: getAdminEmails(),
  };
}
