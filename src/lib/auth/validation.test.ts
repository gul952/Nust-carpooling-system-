import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema, verifySchema } from "./validation";

const valid = {
  name: "Gul Saleem",
  departmentCode: "seecs",
  batch: "2024",
  gender: "MALE",
  degreeLevel: "BACHELORS",
  email: " GSaleem.BSDS24SEECS@seecs.edu.pk ",
  password: "longenough123",
};

describe("registerSchema", () => {
  it("accepts valid input and normalises it", () => {
    const r = registerSchema.parse(valid);
    expect(r.email).toBe("gsaleem.bsds24seecs@seecs.edu.pk");
    expect(r.departmentCode).toBe("SEECS");
    expect(r.batch).toBe(2024);
  });
  it("rejects non-NUST emails", () => {
    expect(registerSchema.safeParse({ ...valid, email: "me@gmail.com" }).success).toBe(
      false,
    );
  });
  it("rejects weak passwords", () => {
    expect(registerSchema.safeParse({ ...valid, password: "short1" }).success).toBe(
      false,
    );
    expect(
      registerSchema.safeParse({ ...valid, password: "onlyletterslong" }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ ...valid, password: "1234567890123" }).success,
    ).toBe(false);
  });
  it("rejects unknown gender or degree values", () => {
    expect(registerSchema.safeParse({ ...valid, gender: "OTHER" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, degreeLevel: "DIPLOMA" }).success).toBe(
      false,
    );
  });
  it("rejects implausible batch years", () => {
    expect(registerSchema.safeParse({ ...valid, batch: 1850 }).success).toBe(false);
  });
});

describe("verifySchema", () => {
  it("requires exactly six digits", () => {
    const base = { email: "a.b24@seecs.edu.pk" };
    expect(verifySchema.safeParse({ ...base, code: "123456" }).success).toBe(true);
    expect(verifySchema.safeParse({ ...base, code: "12345" }).success).toBe(false);
    expect(verifySchema.safeParse({ ...base, code: "12345a" }).success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("does not enforce domain or password policy (avoids leaking account details)", () => {
    expect(
      loginSchema.safeParse({ email: "Anyone@Example.com", password: "x" }).success,
    ).toBe(true);
  });
});
