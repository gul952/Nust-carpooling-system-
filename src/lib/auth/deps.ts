import { getDb } from "@/lib/db";
import { getAdminEmails, requireEnv } from "@/lib/env";
import { createMailer } from "@/lib/mailer";
import type { AuthDeps } from "@/lib/auth/service";

/** Production wiring: real database, real mailer, secrets from the environment. */
export function getAuthDeps(): AuthDeps {
  const { AUTH_SECRET } = requireEnv(["AUTH_SECRET"]);
  return {
    db: getDb(),
    // Built only when an email is actually sent. Login, logout and verifying a code never need SMTP,
    // so a missing mail setup cannot lock existing students out. Registering or resending then fails
    // with the clear "we could not send the email" message instead of a crash.
    mailer: {
      sendVerificationCode: async (args) => createMailer().sendVerificationCode(args),
      sendPasswordResetCode: async (args) => createMailer().sendPasswordResetCode(args),
      sendPasswordChangedNotice: async (args) =>
        createMailer().sendPasswordChangedNotice(args),
    },
    secret: AUTH_SECRET,
    adminEmails: getAdminEmails(),
  };
}
