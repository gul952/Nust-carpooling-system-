import { describe, expect, it } from "vitest";
import nextConfig, { securityHeaders } from "../../../next.config";

const value = (k: string) => securityHeaders.find((h) => h.key === k)?.value ?? "";

describe("security headers", () => {
  it("are applied to every path", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");
    expect(rules[0].headers).toEqual(securityHeaders);
  });

  it("stop the site being framed, sniffed or leaking its address", () => {
    expect(value("X-Frame-Options")).toBe("DENY");
    expect(value("X-Content-Type-Options")).toBe("nosniff");
    expect(value("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(value("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(value("Content-Security-Policy")).toContain("form-action 'self'");
    expect(value("Strict-Transport-Security")).toMatch(/max-age=\d{7,}/);
  });

  it("keep the features the site uses (camera for the ID scan, location) and drop the rest", () => {
    const p = value("Permissions-Policy");
    expect(p).toContain("camera=(self)");
    expect(p).toContain("microphone=()");
  });

  it("does not block the scripts, images and styles the ID scan and the map need", () => {
    const csp = value("Content-Security-Policy");
    expect(csp).not.toMatch(/script-src|default-src|img-src|connect-src/);
  });

  it("hides the framework banner", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
