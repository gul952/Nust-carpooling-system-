import type { PrismaClient } from "@/generated/prisma/client";
import { getDummyHash, hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  generateSessionToken,
  generateVerificationCode,
  hashToken,
  hashVerificationCode,
  verifyVerificationCode,
} from "@/lib/auth/tokens";
import type { RegisterInput } from "@/lib/auth/validation";

export const CODE_TTL_MINUTES = 15;
export const RESEND_COOLDOWN_SECONDS = 60;
export const MAX_CODE_ATTEMPTS = 5;
export const MAX_CODES_PER_HOUR = 5;
export const SESSION_DAYS = 30;

export type AuthErrorCode =
  | "INVALID_DEPARTMENT"
  | "EMAIL_TAKEN"
  | "EMAIL_SEND_FAILED"
  | "RESEND_TOO_SOON"
  | "TOO_MANY_CODES"
  | "INVALID_CODE"
  | "TOO_MANY_ATTEMPTS"
  | "INVALID_CREDENTIALS"
  | "EMAIL_NOT_VERIFIED"
  | "RATE_LIMITED";

const MESSAGES: Record<AuthErrorCode, string> = {
  INVALID_DEPARTMENT: "Choose a valid department.",
  EMAIL_TAKEN: "An account with this email already exists. Log in instead.",
  EMAIL_SEND_FAILED:
    "We could not send the verification email. Please try again shortly.",
  RESEND_TOO_SOON: "Please wait a minute before requesting another code.",
  TOO_MANY_CODES: "Too many codes requested. Please try again in an hour.",
  INVALID_CODE: "That code is incorrect or has expired.",
  TOO_MANY_ATTEMPTS: "Too many incorrect attempts. Request a new code.",
  INVALID_CREDENTIALS: "Incorrect email or password.",
  EMAIL_NOT_VERIFIED: "Verify your NUST email to continue.",
  RATE_LIMITED: "Too many attempts. Please wait a little and try again.",
};

const STATUS: Record<AuthErrorCode, number> = {
  INVALID_DEPARTMENT: 422,
  EMAIL_TAKEN: 409,
  EMAIL_SEND_FAILED: 502,
  RESEND_TOO_SOON: 429,
  TOO_MANY_CODES: 429,
  INVALID_CODE: 400,
  TOO_MANY_ATTEMPTS: 429,
  INVALID_CREDENTIALS: 401,
  EMAIL_NOT_VERIFIED: 403,
  RATE_LIMITED: 429,
};

export class AuthError extends Error {
  readonly status: number;
  constructor(
    readonly code: AuthErrorCode,
    readonly retryAfterSeconds?: number,
  ) {
    super(MESSAGES[code]);
    this.status = STATUS[code];
  }
}

export type Mailer = {
  sendVerificationCode(args: {
    to: string;
    name: string;
    code: string;
    expiresInMinutes: number;
  }): Promise<void>;
  sendPasswordResetCode(args: {
    to: string;
    name: string;
    code: string;
    expiresInMinutes: number;
  }): Promise<void>;
  /** Tells the owner their password was changed, so a stranger's reset cannot go unnoticed. */
  sendPasswordChangedNotice(args: { to: string; name: string }): Promise<void>;
};

export type AuthDeps = {
  db: PrismaClient;
  mailer: Mailer;
  /** HMAC key for verification codes (AUTH_SECRET). */
  secret: string;
  /** Lower-case emails that become ADMIN when verified. */
  adminEmails?: string[];
  now?: () => Date;
};

const nowOf = (d: AuthDeps) => (d.now ?? (() => new Date()))();
const addSeconds = (d: Date, s: number) => new Date(d.getTime() + s * 1000);

// ───────────── Sessions ─────────────

export async function createSession(deps: AuthDeps, studentId: string) {
  const now = nowOf(deps);
  const token = generateSessionToken();
  const expiresAt = addSeconds(now, SESSION_DAYS * 86400);
  await deps.db.session.create({
    data: { studentId, tokenHash: hashToken(token), expiresAt, createdAt: now },
  });
  return { token, expiresAt };
}

export async function getStudentBySessionToken(deps: AuthDeps, token: string) {
  const session = await deps.db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { student: { include: { department: true } } },
  });
  if (!session) return null;
  const now = nowOf(deps);
  if (session.expiresAt <= now) {
    await deps.db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  const s = session.student;
  if (s.accountStatus === "REMOVED" || !s.emailVerifiedAt) return null;
  return s;
}

export async function deleteSession(deps: AuthDeps, token: string) {
  await deps.db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

// ───────────── Verification codes ─────────────

async function issueVerificationCode(
  deps: AuthDeps,
  student: { id: string; email: string; name: string },
) {
  const now = nowOf(deps);

  const recent = await deps.db.emailVerification.findMany({
    where: { studentId: student.id, createdAt: { gt: addSeconds(now, -3600) } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (recent.length >= MAX_CODES_PER_HOUR) throw new AuthError("TOO_MANY_CODES");
  const last = recent[0]?.createdAt;
  if (last) {
    const wait = RESEND_COOLDOWN_SECONDS - (now.getTime() - last.getTime()) / 1000;
    if (wait > 0) throw new AuthError("RESEND_TOO_SOON", Math.ceil(wait));
  }

  const code = generateVerificationCode();
  await deps.db.emailVerification.updateMany({
    where: { studentId: student.id, consumedAt: null },
    data: { consumedAt: now },
  });
  const record = await deps.db.emailVerification.create({
    data: {
      studentId: student.id,
      email: student.email,
      codeHash: hashVerificationCode(student.email, code, deps.secret),
      expiresAt: addSeconds(now, CODE_TTL_MINUTES * 60),
      createdAt: now,
    },
  });
  try {
    await deps.mailer.sendVerificationCode({
      to: student.email,
      name: student.name,
      code,
      expiresInMinutes: CODE_TTL_MINUTES,
    });
  } catch (err) {
    // Do not let a failed send consume the student's resend allowance.
    await deps.db.emailVerification
      .delete({ where: { id: record.id } })
      .catch(() => undefined);
    console.error("verification email failed", err);
    throw new AuthError("EMAIL_SEND_FAILED");
  }
}

// ───────────── Public operations ─────────────

export async function registerStudent(deps: AuthDeps, input: RegisterInput) {
  const department = await deps.db.department.findUnique({
    where: { code: input.departmentCode },
  });
  if (!department) throw new AuthError("INVALID_DEPARTMENT");

  const existing = await deps.db.student.findUnique({ where: { email: input.email } });
  if (existing?.emailVerifiedAt) throw new AuthError("EMAIL_TAKEN");

  const passwordHash = await hashPassword(input.password);
  const data = {
    name: input.name,
    departmentCode: input.departmentCode,
    batch: input.batch,
    degreeLevel: input.degreeLevel,
    gender: input.gender,
    passwordHash,
  };

  let student;
  try {
    // An unverified registration can be redone (typo in details, lost email): it is simply overwritten.
    student = existing
      ? await deps.db.student.update({ where: { id: existing.id }, data })
      : await deps.db.student.create({ data: { ...data, email: input.email } });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") throw new AuthError("EMAIL_TAKEN");
    throw err;
  }

  await issueVerificationCode(deps, student);
  return { email: student.email };
}

/** Never reveals whether an account exists: silently does nothing for unknown or verified emails. */
export async function resendVerificationCode(deps: AuthDeps, email: string) {
  const student = await deps.db.student.findUnique({ where: { email } });
  if (!student || student.emailVerifiedAt || student.accountStatus === "REMOVED") return;
  await issueVerificationCode(deps, student);
}

export async function verifyEmail(
  deps: AuthDeps,
  input: { email: string; code: string },
) {
  const now = nowOf(deps);
  const student = await deps.db.student.findUnique({ where: { email: input.email } });
  if (!student || student.accountStatus === "REMOVED")
    throw new AuthError("INVALID_CODE");

  const record = await deps.db.emailVerification.findFirst({
    where: { studentId: student.id, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!record) throw new AuthError("INVALID_CODE");
  if (record.attempts >= MAX_CODE_ATTEMPTS) throw new AuthError("TOO_MANY_ATTEMPTS");

  if (!verifyVerificationCode(student.email, input.code, record.codeHash, deps.secret)) {
    const updated = await deps.db.emailVerification.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    throw new AuthError(
      updated.attempts >= MAX_CODE_ATTEMPTS ? "TOO_MANY_ATTEMPTS" : "INVALID_CODE",
    );
  }

  const isAdmin = (deps.adminEmails ?? []).includes(student.email);
  const [verified] = await deps.db.$transaction([
    deps.db.student.update({
      where: { id: student.id },
      data: {
        emailVerifiedAt: student.emailVerifiedAt ?? now,
        ...(isAdmin ? { role: "ADMIN" } : {}),
      },
    }),
    deps.db.emailVerification.update({
      where: { id: record.id },
      data: { consumedAt: now },
    }),
  ]);
  const session = await createSession(deps, verified.id);
  return { student: verified, ...session };
}

export async function loginStudent(
  deps: AuthDeps,
  input: { email: string; password: string },
) {
  const student = await deps.db.student.findUnique({ where: { email: input.email } });
  // Always run a hash comparison so timing does not reveal whether the account exists.
  const ok = await verifyPassword(
    input.password,
    student?.passwordHash ?? (await getDummyHash()),
  );
  if (!student || !student.passwordHash || !ok || student.accountStatus === "REMOVED") {
    throw new AuthError("INVALID_CREDENTIALS");
  }
  if (!student.emailVerifiedAt) throw new AuthError("EMAIL_NOT_VERIFIED");
  // An email added to ADMIN_EMAILS after the account was verified becomes an admin at next login.
  if (student.role !== "ADMIN" && (deps.adminEmails ?? []).includes(student.email)) {
    student.role = (
      await deps.db.student.update({ where: { id: student.id }, data: { role: "ADMIN" } })
    ).role;
  }
  const session = await createSession(deps, student.id);
  return { student, ...session };
}
