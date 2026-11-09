import { afterEach, describe, expect, it, vi } from "vitest";
import { getAuthDeps } from "./deps";

afterEach(() => vi.unstubAllEnvs());

describe("production wiring without mail settings", () => {
  function productionWithoutSmtp() {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_SECRET", "x".repeat(40));
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@127.0.0.1:1/db");
    vi.stubEnv("SMTP_HOST", "");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASS", "");
  }

  it("still builds, so login, logout and verify do not need SMTP", () => {
    productionWithoutSmtp();
    expect(() => getAuthDeps()).not.toThrow();
  });

  it("fails only when an email is actually sent, which registration reports as a clear error", async () => {
    productionWithoutSmtp();
    const deps = getAuthDeps();
    await expect(
      deps.mailer.sendVerificationCode({
        to: "a.bscs24seecs@seecs.edu.pk",
        name: "A B",
        code: "123456",
        expiresInMinutes: 15,
      }),
    ).rejects.toThrow(/SMTP_HOST, SMTP_USER and SMTP_PASS/);
  });

  it("still refuses to build without a signing secret", () => {
    productionWithoutSmtp();
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => getAuthDeps()).toThrow(/AUTH_SECRET/);
  });
});
