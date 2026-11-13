import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requestPasswordReset, resetPassword } from "@/lib/auth/password-reset";
import {
  AuthError,
  CODE_TTL_MINUTES,
  MAX_CODE_ATTEMPTS,
  MAX_CODES_PER_HOUR,
  RESEND_COOLDOWN_SECONDS,
  loginStudent,
  registerStudent,
  verifyEmail,
  type AuthDeps,
  type Mailer,
} from "@/lib/auth/service";
import { forgotSchema, registerSchema, resetSchema } from "@/lib/auth/validation";
import { createTestDb, type TestDb } from "../helpers/test-db";

const SECRET = "s".repeat(32);
const EMAIL = "ali.bscs24seecs@seecs.edu.pk";
const OLD = "oldpassword1";
const NEW = "brandnew-pass-2";
let tdb: TestDb;
let clock = new Date("2026-10-10T08:00:00Z");
let signUpCodes: string[] = [];
let resetMails: { to: string; code: string }[] = [];
let notices: string[] = [];
let failReset = false;

const mailer: Mailer = {
  async sendVerificationCode({ code }) {
    signUpCodes.push(code);
  },
  async sendPasswordResetCode({ to, code }) {
    if (failReset) throw new Error("smtp down");
    resetMails.push({ to, code });
  },
  async sendPasswordChangedNotice({ to }) {
    notices.push(to);
  },
};
const deps = (): AuthDeps => ({
  db: tdb.prisma,
  mailer,
  secret: SECRET,
  now: () => clock,
});
const advance = (sec: number) => (clock = new Date(clock.getTime() + sec * 1000));

beforeAll(async () => {
  tdb = await createTestDb();
});
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
  clock = new Date("2026-10-10T08:00:00Z");
  signUpCodes = [];
  resetMails = [];
  notices = [];
  failReset = false;
});

async function verifiedStudent(email = EMAIL) {
  await registerStudent(
    deps(),
    registerSchema.parse({
      name: "Ali Khan",
      departmentCode: "SEECS",
      batch: 2024,
      gender: "MALE",
      degreeLevel: "BACHELORS",
      email,
      password: OLD,
    }),
  );
  await verifyEmail(deps(), { email, code: signUpCodes.at(-1)! });
}
/** Asks for a code the way the route does: the email is sent after the reply. */
async function ask(email = EMAIL) {
  const r = await requestPasswordReset(deps(), email);
  await r.deliver?.();
  return r;
}
const lastCode = () => resetMails.at(-1)!.code;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof AuthError) return e.code;
    throw e;
  }
  return null;
};
const canLogin = (password: string) =>
  loginStudent(deps(), { email: EMAIL, password }).then(
    () => true,
    () => false,
  );

describe("asking for a code", () => {
  it("emails a 6-digit code to a verified student and stores only its hash", async () => {
    await verifiedStudent();
    await ask();
    expect(resetMails).toHaveLength(1);
    expect(resetMails[0].to).toBe(EMAIL);
    expect(resetMails[0].code).toMatch(/^\d{6}$/);
    const rec = await tdb.prisma.passwordReset.findFirstOrThrow();
    expect(rec.codeHash).not.toContain(lastCode());
    expect(rec.expiresAt.getTime() - rec.createdAt.getTime()).toBe(
      CODE_TTL_MINUTES * 60_000,
    );
  });

  it("does nothing, and gives nothing away, for an unknown, unverified or removed account", async () => {
    // unknown
    const unknown = await requestPasswordReset(deps(), "nobody.bscs24seecs@seecs.edu.pk");
    expect(unknown.deliver).toBeUndefined();
    // unverified
    await registerStudent(
      deps(),
      registerSchema.parse({
        name: "No Code",
        departmentCode: "SEECS",
        batch: 2024,
        gender: "MALE",
        degreeLevel: "BACHELORS",
        email: "nocode.bscs24seecs@seecs.edu.pk",
        password: OLD,
      }),
    );
    expect(
      (await requestPasswordReset(deps(), "nocode.bscs24seecs@seecs.edu.pk")).deliver,
    ).toBeUndefined();
    // removed
    await verifiedStudent();
    await tdb.prisma.student.update({
      where: { email: EMAIL },
      data: { accountStatus: "REMOVED", removedAt: new Date() },
    });
    expect((await requestPasswordReset(deps(), EMAIL)).deliver).toBeUndefined();
    expect(resetMails).toEqual([]);
    expect(await tdb.prisma.passwordReset.count()).toBe(0);
  });

  it("is silent, not an error, when asked again too soon or too often", async () => {
    await verifiedStudent();
    await ask();
    expect((await requestPasswordReset(deps(), EMAIL)).deliver).toBeUndefined(); // within the cooldown
    expect(resetMails).toHaveLength(1);
    for (let i = 1; i < MAX_CODES_PER_HOUR; i++) {
      advance(RESEND_COOLDOWN_SECONDS + 1);
      await ask();
    }
    expect(resetMails).toHaveLength(MAX_CODES_PER_HOUR);
    advance(RESEND_COOLDOWN_SECONDS + 1);
    expect((await requestPasswordReset(deps(), EMAIL)).deliver).toBeUndefined(); // hourly cap
    advance(3600);
    expect((await requestPasswordReset(deps(), EMAIL)).deliver).toBeDefined(); // a new hour
  });

  it("makes a new code replace the old one", async () => {
    await verifiedStudent();
    await ask();
    const first = lastCode();
    advance(RESEND_COOLDOWN_SECONDS + 1);
    await ask();
    expect(
      await code(resetPassword(deps(), { email: EMAIL, code: first, password: NEW })),
    ).toBe("INVALID_CODE");
    await resetPassword(deps(), { email: EMAIL, code: lastCode(), password: NEW });
    expect(await canLogin(NEW)).toBe(true);
  });

  it("does not use up the allowance when the email cannot be sent", async () => {
    await verifiedStudent();
    failReset = true;
    await ask(); // the failure is logged, never shown
    expect(await tdb.prisma.passwordReset.count()).toBe(0);
    failReset = false;
    await ask(); // so asking again at once still works
    expect(resetMails).toHaveLength(1);
  });
});

describe("choosing a new password", () => {
  it("changes the password, signs the student out everywhere, and sends a notice", async () => {
    await verifiedStudent();
    const first = await loginStudent(deps(), { email: EMAIL, password: OLD });
    const second = await loginStudent(deps(), { email: EMAIL, password: OLD });
    expect(
      await tdb.prisma.session.count({ where: { studentId: first.student.id } }),
    ).toBe(3); // verify + 2 logins
    await ask();
    const done = await resetPassword(deps(), {
      email: EMAIL,
      code: lastCode(),
      password: NEW,
    });
    await done.notify();
    expect(await canLogin(NEW)).toBe(true);
    expect(await canLogin(OLD)).toBe(false);
    // Every old session is gone (the login just above made one new one).
    const left = await tdb.prisma.session.findMany({
      where: { studentId: first.student.id },
    });
    expect(left).toHaveLength(1);
    expect(left.map((s) => s.id)).not.toContain(second.token);
    expect(notices).toEqual([EMAIL]);
    const stored = await tdb.prisma.student.findUniqueOrThrow({
      where: { email: EMAIL },
    });
    expect(stored.passwordHash).toMatch(/^scrypt\$/);
    expect(stored.passwordHash).not.toContain(NEW);
  });

  it("works once only", async () => {
    await verifiedStudent();
    await ask();
    const c = lastCode();
    await resetPassword(deps(), { email: EMAIL, code: c, password: NEW });
    expect(
      await code(
        resetPassword(deps(), { email: EMAIL, code: c, password: "another-pass-3" }),
      ),
    ).toBe("INVALID_CODE");
    expect(await canLogin(NEW)).toBe(true);
    expect(await canLogin("another-pass-3")).toBe(false);
  });

  it("two simultaneous attempts with the same code change the password once", async () => {
    await verifiedStudent();
    await ask();
    const c = lastCode();
    const runs = await Promise.allSettled([
      resetPassword(deps(), { email: EMAIL, code: c, password: "first-choice-1" }),
      resetPassword(deps(), { email: EMAIL, code: c, password: "second-choice-2" }),
    ]);
    expect(runs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const winners =
      Number(await canLogin("first-choice-1")) +
      Number(await canLogin("second-choice-2"));
    expect(winners).toBe(1);
  });

  it("refuses a wrong code, and locks the code after five wrong tries even if the right one follows", async () => {
    await verifiedStudent();
    await ask();
    const right = lastCode();
    const wrong = right === "000000" ? "111111" : "000000";
    for (let i = 1; i < MAX_CODE_ATTEMPTS; i++)
      expect(
        await code(resetPassword(deps(), { email: EMAIL, code: wrong, password: NEW })),
      ).toBe("INVALID_CODE");
    expect(
      await code(resetPassword(deps(), { email: EMAIL, code: wrong, password: NEW })),
    ).toBe("TOO_MANY_ATTEMPTS");
    expect(
      await code(resetPassword(deps(), { email: EMAIL, code: right, password: NEW })),
    ).toBe("TOO_MANY_ATTEMPTS");
    expect(await canLogin(OLD)).toBe(true); // nothing changed
  });

  it("refuses an expired code", async () => {
    await verifiedStudent();
    await ask();
    advance(CODE_TTL_MINUTES * 60 + 1);
    expect(
      await code(
        resetPassword(deps(), { email: EMAIL, code: lastCode(), password: NEW }),
      ),
    ).toBe("INVALID_CODE");
    expect(await canLogin(OLD)).toBe(true);
  });

  it("gives the same answer for an unknown email as for a wrong code", async () => {
    await verifiedStudent();
    await ask();
    const wrong = lastCode() === "000000" ? "111111" : "000000";
    const a = await code(
      resetPassword(deps(), { email: EMAIL, code: wrong, password: NEW }),
    );
    const b = await code(
      resetPassword(deps(), {
        email: "nobody.bscs24seecs@seecs.edu.pk",
        code: wrong,
        password: NEW,
      }),
    );
    expect(a).toBe("INVALID_CODE");
    expect(b).toBe("INVALID_CODE");
  });

  it("cannot reset a removed or unverified account, even with a code", async () => {
    await verifiedStudent();
    await ask();
    const c = lastCode();
    await tdb.prisma.student.update({
      where: { email: EMAIL },
      data: { accountStatus: "REMOVED", removedAt: new Date() },
    });
    expect(
      await code(resetPassword(deps(), { email: EMAIL, code: c, password: NEW })),
    ).toBe("INVALID_CODE");
  });

  it("keeps the sign-up code and the reset code apart", async () => {
    // A sign-up code never works as a reset code, and a reset code never verifies an email.
    await registerStudent(
      deps(),
      registerSchema.parse({
        name: "Ali Khan",
        departmentCode: "SEECS",
        batch: 2024,
        gender: "MALE",
        degreeLevel: "BACHELORS",
        email: EMAIL,
        password: OLD,
      }),
    );
    const signUp = signUpCodes.at(-1)!;
    // Unverified: no reset code can even be requested, and the sign-up code is not accepted here.
    expect((await requestPasswordReset(deps(), EMAIL)).deliver).toBeUndefined();
    expect(
      await code(resetPassword(deps(), { email: EMAIL, code: signUp, password: NEW })),
    ).toBe("INVALID_CODE");
    await verifyEmail(deps(), { email: EMAIL, code: signUp });
    await ask();
    expect(
      await code(
        resetPassword(deps(), {
          email: EMAIL,
          code: signUp === lastCode() ? "123456" : signUp,
          password: NEW,
        }),
      ),
    ).toBe("INVALID_CODE");
  });
});

describe("the request shapes", () => {
  it("require a NUST email, a 6-digit code and a password that follows the sign-up rules", () => {
    expect(forgotSchema.safeParse({ email: "someone@gmail.com" }).success).toBe(false);
    expect(forgotSchema.safeParse({ email: EMAIL }).success).toBe(true);
    const ok = { email: EMAIL, code: "123456", password: NEW };
    expect(resetSchema.safeParse(ok).success).toBe(true);
    expect(resetSchema.safeParse({ ...ok, code: "12345" }).success).toBe(false);
    expect(resetSchema.safeParse({ ...ok, code: "abcdef" }).success).toBe(false);
    expect(resetSchema.safeParse({ ...ok, password: "short1" }).success).toBe(false);
    expect(
      resetSchema.safeParse({ ...ok, password: "onlyletterspassword" }).success,
    ).toBe(false);
    expect(resetSchema.safeParse({ ...ok, password: "x1".repeat(150) }).success).toBe(
      false,
    );
  });
});
