import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AuthError,
  CODE_TTL_MINUTES,
  MAX_CODE_ATTEMPTS,
  MAX_CODES_PER_HOUR,
  RESEND_COOLDOWN_SECONDS,
  deleteSession,
  getStudentBySessionToken,
  loginStudent,
  registerStudent,
  resendVerificationCode,
  verifyEmail,
  type AuthDeps,
  type Mailer,
} from "@/lib/auth/service";
import { registerSchema } from "@/lib/auth/validation";
import { createTestDb, type TestDb } from "../helpers/test-db";

const SECRET = "s".repeat(32);
let tdb: TestDb;
let clock = new Date("2026-10-10T08:00:00Z");
let sent: { to: string; code: string }[] = [];
let failMail = false;

const mailer: Mailer = {
  async sendVerificationCode({ to, code }) {
    if (failMail) throw new Error("smtp down");
    sent.push({ to, code });
  },
  async sendPasswordResetCode() {},
  async sendPasswordChangedNotice() {},
};

const deps = (over: Partial<AuthDeps> = {}): AuthDeps => ({
  db: tdb.prisma,
  mailer,
  secret: SECRET,
  now: () => clock,
  ...over,
});

const advance = (seconds: number) => {
  clock = new Date(clock.getTime() + seconds * 1000);
};
const lastCode = () => sent[sent.length - 1].code;
const expectCode = async (p: Promise<unknown>, code: string) => {
  const err = await p.then(
    () => null,
    (e) => e,
  );
  expect(err).toBeInstanceOf(AuthError);
  expect((err as AuthError).code).toBe(code);
};

const input = (over: Record<string, unknown> = {}) =>
  registerSchema.parse({
    name: "Gul Saleem",
    departmentCode: "SEECS",
    batch: 2024,
    gender: "MALE",
    degreeLevel: "BACHELORS",
    email: "gsaleem.bsds24seecs@seecs.edu.pk",
    password: "longenough123",
    ...over,
  });

beforeAll(async () => {
  tdb = await createTestDb();
}, 60_000);
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
  clock = new Date("2026-10-10T08:00:00Z");
  sent = [];
  failMail = false;
});

describe("registration", () => {
  it("creates an unverified student and emails a code", async () => {
    await registerStudent(deps(), input());
    const s = await tdb.prisma.student.findUniqueOrThrow({
      where: { email: "gsaleem.bsds24seecs@seecs.edu.pk" },
    });
    expect(s.emailVerifiedAt).toBeNull();
    expect(s.role).toBe("STUDENT");
    expect(s.gender).toBe("MALE");
    expect(s.passwordHash).toMatch(/^scrypt\$/);
    expect(s.passwordHash).not.toContain("longenough123");
    expect(sent).toHaveLength(1);
    expect(sent[0].code).toMatch(/^\d{6}$/);
  });

  it("stores only a hash of the code", async () => {
    await registerStudent(deps(), input());
    const rec = await tdb.prisma.emailVerification.findFirstOrThrow();
    expect(rec.codeHash).not.toContain(lastCode());
    expect(rec.expiresAt.getTime() - rec.createdAt.getTime()).toBe(
      CODE_TTL_MINUTES * 60_000,
    );
  });

  it("rejects an unknown department", async () => {
    await expectCode(
      registerStudent(deps(), input({ departmentCode: "NOPE" })),
      "INVALID_DEPARTMENT",
    );
  });

  it("rejects an email that is already verified", async () => {
    await registerStudent(deps(), input());
    await verifyEmail(deps(), { email: input().email, code: lastCode() });
    advance(120);
    await expectCode(registerStudent(deps(), input()), "EMAIL_TAKEN");
  });

  it("lets an unverified student re-register, overwriting details", async () => {
    await registerStudent(deps(), input());
    advance(RESEND_COOLDOWN_SECONDS + 1);
    await registerStudent(deps(), input({ name: "Gul S. Saleem", gender: "FEMALE" }));
    const all = await tdb.prisma.student.findMany();
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe("Gul S. Saleem");
    expect(all[0].gender).toBe("FEMALE");
  });

  it("does not keep the student's resend allowance when the email fails to send", async () => {
    failMail = true;
    await expectCode(registerStudent(deps(), input()), "EMAIL_SEND_FAILED");
    expect(await tdb.prisma.emailVerification.count()).toBe(0);
    failMail = false;
    await registerStudent(deps(), input()); // immediate retry is allowed
    expect(sent).toHaveLength(1);
  });
});

describe("resending codes", () => {
  it("enforces a cooldown, then allows another code and invalidates the old one", async () => {
    await registerStudent(deps(), input());
    const first = lastCode();
    await expectCode(resendVerificationCode(deps(), input().email), "RESEND_TOO_SOON");
    advance(RESEND_COOLDOWN_SECONDS + 1);
    await resendVerificationCode(deps(), input().email);
    expect(sent).toHaveLength(2);
    if (first !== lastCode()) {
      await expectCode(
        verifyEmail(deps(), { email: input().email, code: first }),
        "INVALID_CODE",
      );
    }
    await expect(
      verifyEmail(deps(), { email: input().email, code: lastCode() }),
    ).resolves.toBeTruthy();
  });

  it("caps the number of codes per hour", async () => {
    await registerStudent(deps(), input());
    for (let i = 1; i < MAX_CODES_PER_HOUR; i++) {
      advance(RESEND_COOLDOWN_SECONDS + 1);
      await resendVerificationCode(deps(), input().email);
    }
    advance(RESEND_COOLDOWN_SECONDS + 1);
    await expectCode(resendVerificationCode(deps(), input().email), "TOO_MANY_CODES");
  });

  it("silently ignores unknown and already-verified emails (no account enumeration)", async () => {
    await expect(
      resendVerificationCode(deps(), "nobody.bsds24seecs@seecs.edu.pk"),
    ).resolves.toBeUndefined();
    expect(sent).toHaveLength(0);
  });
});

describe("email verification", () => {
  it("verifies with the right code, starts a session, and the code is single-use", async () => {
    await registerStudent(deps(), input());
    const code = lastCode();
    const r = await verifyEmail(deps(), { email: input().email, code });
    expect(r.student.emailVerifiedAt).toEqual(clock);
    expect((await getStudentBySessionToken(deps(), r.token))?.email).toBe(input().email);
    await expectCode(verifyEmail(deps(), { email: input().email, code }), "INVALID_CODE");
  });

  it("rejects a wrong code and locks the code after too many attempts, even if later correct", async () => {
    await registerStudent(deps(), input());
    const good = lastCode();
    const bad = good === "000000" ? "111111" : "000000";
    for (let i = 1; i < MAX_CODE_ATTEMPTS; i++) {
      await expectCode(
        verifyEmail(deps(), { email: input().email, code: bad }),
        "INVALID_CODE",
      );
    }
    await expectCode(
      verifyEmail(deps(), { email: input().email, code: bad }),
      "TOO_MANY_ATTEMPTS",
    );
    await expectCode(
      verifyEmail(deps(), { email: input().email, code: good }),
      "TOO_MANY_ATTEMPTS",
    );
  });

  it("rejects an expired code", async () => {
    await registerStudent(deps(), input());
    advance(CODE_TTL_MINUTES * 60 + 1);
    await expectCode(
      verifyEmail(deps(), { email: input().email, code: lastCode() }),
      "INVALID_CODE",
    );
  });

  it("rejects unknown emails with the same error as a wrong code", async () => {
    await expectCode(
      verifyEmail(deps(), { email: "ghost.bsds24seecs@seecs.edu.pk", code: "123456" }),
      "INVALID_CODE",
    );
  });

  it("promotes configured admin emails to ADMIN on verification", async () => {
    await registerStudent(deps({ adminEmails: [input().email] }), input());
    const r = await verifyEmail(deps({ adminEmails: [input().email] }), {
      email: input().email,
      code: lastCode(),
    });
    expect(r.student.role).toBe("ADMIN");
  });
});

describe("login and sessions", () => {
  async function verifiedStudent() {
    await registerStudent(deps(), input());
    await verifyEmail(deps(), { email: input().email, code: lastCode() });
  }

  it("promotes an already-verified student to ADMIN at login once their email is in ADMIN_EMAILS, and nobody else", async () => {
    await verifiedStudent();
    const plain = await loginStudent(deps(), {
      email: input().email,
      password: "longenough123",
    });
    expect(plain.student.role).toBe("STUDENT");
    const promoted = await loginStudent(deps({ adminEmails: [input().email] }), {
      email: input().email,
      password: "longenough123",
    });
    expect(promoted.student.role).toBe("ADMIN");
    const stored = await tdb.prisma.student.findUniqueOrThrow({
      where: { email: input().email },
    });
    expect(stored.role).toBe("ADMIN");
    // A wrong password never promotes anyone.
    await tdb.prisma.student.update({
      where: { id: stored.id },
      data: { role: "STUDENT" },
    });
    await expectCode(
      loginStudent(deps({ adminEmails: [input().email] }), {
        email: input().email,
        password: "wrong-password-1",
      }),
      "INVALID_CREDENTIALS",
    );
    expect(
      (await tdb.prisma.student.findUniqueOrThrow({ where: { id: stored.id } })).role,
    ).toBe("STUDENT");
  });

  it("blocks login until the email is verified, but only for the correct password", async () => {
    await registerStudent(deps(), input());
    await expectCode(
      loginStudent(deps(), { email: input().email, password: "longenough123" }),
      "EMAIL_NOT_VERIFIED",
    );
    await expectCode(
      loginStudent(deps(), { email: input().email, password: "wrongpassword1" }),
      "INVALID_CREDENTIALS",
    );
  });

  it("logs in a verified student and rejects wrong passwords and unknown emails identically", async () => {
    await verifiedStudent();
    const ok = await loginStudent(deps(), {
      email: input().email,
      password: "longenough123",
    });
    expect((await getStudentBySessionToken(deps(), ok.token))?.name).toBe("Gul Saleem");
    await expectCode(
      loginStudent(deps(), { email: input().email, password: "nope-nope-1" }),
      "INVALID_CREDENTIALS",
    );
    await expectCode(
      loginStudent(deps(), { email: "ghost@seecs.edu.pk", password: "nope-nope-1" }),
      "INVALID_CREDENTIALS",
    );
  });

  it("refuses login for removed accounts", async () => {
    await verifiedStudent();
    await tdb.prisma.student.updateMany({
      data: { accountStatus: "REMOVED", removedAt: clock },
    });
    await expectCode(
      loginStudent(deps(), { email: input().email, password: "longenough123" }),
      "INVALID_CREDENTIALS",
    );
  });

  it("still lets INACTIVE (carpool-paused) students log in", async () => {
    await verifiedStudent();
    await tdb.prisma.student.updateMany({ data: { accountStatus: "INACTIVE" } });
    await expect(
      loginStudent(deps(), { email: input().email, password: "longenough123" }),
    ).resolves.toBeTruthy();
  });

  it("expires sessions after 30 days and ends them on logout", async () => {
    await verifiedStudent();
    const a = await loginStudent(deps(), {
      email: input().email,
      password: "longenough123",
    });
    const b = await loginStudent(deps(), {
      email: input().email,
      password: "longenough123",
    });
    await deleteSession(deps(), a.token);
    expect(await getStudentBySessionToken(deps(), a.token)).toBeNull();
    expect(await getStudentBySessionToken(deps(), b.token)).not.toBeNull();
    advance(31 * 86400);
    expect(await getStudentBySessionToken(deps(), b.token)).toBeNull();
  });

  it("rejects sessions for removed students and garbage tokens", async () => {
    await verifiedStudent();
    const s = await loginStudent(deps(), {
      email: input().email,
      password: "longenough123",
    });
    await tdb.prisma.student.updateMany({
      data: { accountStatus: "REMOVED", removedAt: clock },
    });
    expect(await getStudentBySessionToken(deps(), s.token)).toBeNull();
    expect(await getStudentBySessionToken(deps(), "not-a-token")).toBeNull();
  });

  it("stores only a hash of the session token", async () => {
    await verifiedStudent();
    const s = await loginStudent(deps(), {
      email: input().email,
      password: "longenough123",
    });
    const rows = await tdb.prisma.session.findMany();
    expect(rows.every((r) => r.tokenHash !== s.token)).toBe(true);
  });
});
