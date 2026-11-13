import { hashPassword } from "@/lib/auth/password";
import {
  AuthError,
  CODE_TTL_MINUTES,
  MAX_CODE_ATTEMPTS,
  MAX_CODES_PER_HOUR,
  RESEND_COOLDOWN_SECONDS,
  type AuthDeps,
} from "@/lib/auth/service";
import {
  generateVerificationCode,
  hashVerificationCode,
  verifyVerificationCode,
} from "@/lib/auth/tokens";

/**
 * Forgot password. Two steps: ask for a code (sent to the student's NUST email), then send the code
 * with a new password.
 *
 * Asking never reveals whether an email has an account: it behaves the same for unknown, unverified
 * and removed accounts, and even a rate-limited or failed send looks the same from outside. The code
 * is separate from the sign-up code (its own table and its own hash), lasts 15 minutes and allows 5
 * wrong tries. A successful reset signs the student out everywhere and emails them a notice.
 */
const nowOf = (d: AuthDeps) => (d.now ?? (() => new Date()))();
const addSeconds = (d: Date, s: number) => new Date(d.getTime() + s * 1000);
/** The code is hashed together with the email and a purpose tag, so no other code can ever match it. */
const subject = (email: string) => `${email}|password-reset`;

export type ResetRequest = {
  /** Sends the email. The caller runs it after replying, so reply timing does not reveal whether an account exists. */
  deliver?: () => Promise<void>;
};

export async function requestPasswordReset(
  deps: AuthDeps,
  email: string,
): Promise<ResetRequest> {
  const now = nowOf(deps);
  const student = await deps.db.student.findUnique({ where: { email } });
  if (!student || !student.emailVerifiedAt || student.accountStatus === "REMOVED")
    return {};

  const recent = await deps.db.passwordReset.findMany({
    where: { studentId: student.id, createdAt: { gt: addSeconds(now, -3600) } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  // Too soon or too many: do nothing, silently (an error would show that the account exists).
  if (recent.length >= MAX_CODES_PER_HOUR) return {};
  const last = recent[0]?.createdAt;
  if (last && (now.getTime() - last.getTime()) / 1000 < RESEND_COOLDOWN_SECONDS)
    return {};

  const code = generateVerificationCode();
  await deps.db.passwordReset.updateMany({
    where: { studentId: student.id, consumedAt: null },
    data: { consumedAt: now },
  });
  const record = await deps.db.passwordReset.create({
    data: {
      studentId: student.id,
      codeHash: hashVerificationCode(subject(student.email), code, deps.secret),
      expiresAt: addSeconds(now, CODE_TTL_MINUTES * 60),
      createdAt: now,
    },
  });
  return {
    deliver: async () => {
      try {
        await deps.mailer.sendPasswordResetCode({
          to: student.email,
          name: student.name,
          code,
          expiresInMinutes: CODE_TTL_MINUTES,
        });
      } catch (err) {
        // A failed send must not use up the student's allowance.
        await deps.db.passwordReset
          .delete({ where: { id: record.id } })
          .catch(() => undefined);
        console.error(
          "password reset email failed",
          err instanceof Error ? err.message : err,
        );
      }
    },
  };
}

/** Checks the code, sets the new password, signs the student out everywhere. */
export async function resetPassword(
  deps: AuthDeps,
  input: { email: string; code: string; password: string },
): Promise<{ notify: () => Promise<void> }> {
  const now = nowOf(deps);
  const student = await deps.db.student.findUnique({ where: { email: input.email } });
  if (!student || !student.emailVerifiedAt || student.accountStatus === "REMOVED")
    throw new AuthError("INVALID_CODE");

  const record = await deps.db.passwordReset.findFirst({
    where: { studentId: student.id, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!record) throw new AuthError("INVALID_CODE");
  if (record.attempts >= MAX_CODE_ATTEMPTS) throw new AuthError("TOO_MANY_ATTEMPTS");

  if (
    !verifyVerificationCode(
      subject(student.email),
      input.code,
      record.codeHash,
      deps.secret,
    )
  ) {
    const updated = await deps.db.passwordReset.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AuthError(
      updated.attempts >= MAX_CODE_ATTEMPTS ? "TOO_MANY_ATTEMPTS" : "INVALID_CODE",
    );
  }

  const passwordHash = await hashPassword(input.password);
  await deps.db.$transaction(async (tx) => {
    // The code can be used once: claim it first, so two simultaneous requests cannot both succeed.
    const claimed = await tx.passwordReset.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (claimed.count !== 1) throw new AuthError("INVALID_CODE");
    await tx.student.update({ where: { id: student.id }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { studentId: student.id } });
    await tx.passwordReset.updateMany({
      where: { studentId: student.id, consumedAt: null },
      data: { consumedAt: now },
    });
  });
  return {
    notify: async () => {
      try {
        await deps.mailer.sendPasswordChangedNotice({
          to: student.email,
          name: student.name,
        });
      } catch (err) {
        console.error(
          "password changed notice failed",
          err instanceof Error ? err.message : err,
        );
      }
    },
  };
}
