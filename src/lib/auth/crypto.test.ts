import { describe, expect, it } from "vitest";
import { getDummyHash, hashPassword, verifyPassword } from "./password";
import {
  generateSessionToken,
  generateVerificationCode,
  hashToken,
  hashVerificationCode,
  verifyVerificationCode,
} from "./tokens";

const SECRET = "x".repeat(32);

describe("password hashing", () => {
  it("verifies the right password and rejects the wrong one", async () => {
    const h = await hashPassword("correct horse 42");
    expect(await verifyPassword("correct horse 42", h)).toBe(true);
    expect(await verifyPassword("wrong horse 42", h)).toBe(false);
  });
  it("salts: the same password hashes differently each time", async () => {
    expect(await hashPassword("same-pass-1")).not.toBe(await hashPassword("same-pass-1"));
  });
  it("rejects malformed stored hashes without throwing", async () => {
    expect(await verifyPassword("x", "garbage")).toBe(false);
    expect(await verifyPassword("x", "bcrypt$1$2$3$4$5")).toBe(false);
  });
  it("provides a dummy hash for timing equalisation", async () => {
    expect(await verifyPassword("anything", await getDummyHash())).toBe(false);
  });
});

describe("tokens and codes", () => {
  it("generates unique url-safe session tokens and hashes them deterministically", () => {
    const a = generateSessionToken();
    expect(a).not.toBe(generateSessionToken());
    expect(a).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(a);
  });
  it("generates 6-digit codes, zero-padded", () => {
    for (let i = 0; i < 200; i++) expect(generateVerificationCode()).toMatch(/^\d{6}$/);
  });
  it("verifies a code only for the same email, code and secret", () => {
    const h = hashVerificationCode("a@seecs.edu.pk", "123456", SECRET);
    expect(verifyVerificationCode("a@seecs.edu.pk", "123456", h, SECRET)).toBe(true);
    expect(verifyVerificationCode("A@seecs.edu.pk", "123456", h, SECRET)).toBe(true);
    expect(verifyVerificationCode("a@seecs.edu.pk", "123457", h, SECRET)).toBe(false);
    expect(verifyVerificationCode("b@seecs.edu.pk", "123456", h, SECRET)).toBe(false);
    expect(verifyVerificationCode("a@seecs.edu.pk", "123456", h, "y".repeat(32))).toBe(
      false,
    );
  });
});
