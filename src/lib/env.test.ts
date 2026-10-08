import { describe, expect, it } from "vitest";
import { getAdminEmails, parseEnv, requireEnv } from "./env";

describe("parseEnv", () => {
  it("accepts an empty environment and applies defaults", () => {
    expect(parseEnv({}).NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
  });

  it("treats empty strings as unset", () => {
    expect(parseEnv({ DATABASE_URL: "" }).DATABASE_URL).toBeUndefined();
  });

  it("rejects a short AUTH_SECRET", () => {
    expect(() => parseEnv({ AUTH_SECRET: "short" })).toThrow();
  });

  it("coerces SMTP_PORT to a number", () => {
    expect(parseEnv({ SMTP_PORT: "465" }).SMTP_PORT).toBe(465);
  });
});

describe("requireEnv", () => {
  it("throws naming every missing key", () => {
    expect(() => requireEnv(["DATABASE_URL", "SMTP_USER"], {})).toThrow(
      /DATABASE_URL, SMTP_USER/,
    );
  });

  it("returns values when present", () => {
    expect(
      requireEnv(["DATABASE_URL"], { DATABASE_URL: "postgres://x" }).DATABASE_URL,
    ).toBe("postgres://x");
  });
});

describe("getAdminEmails", () => {
  it("splits, trims and lowercases", () => {
    expect(getAdminEmails({ ADMIN_EMAILS: " A@x.pk , b@x.pk ,," })).toEqual([
      "a@x.pk",
      "b@x.pk",
    ]);
  });

  it("returns an empty list when unset", () => {
    expect(getAdminEmails({})).toEqual([]);
  });
});
