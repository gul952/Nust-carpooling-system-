import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A standing authorization audit. It reads the source of every API route and page, so a new route
 * or page that forgets its sign-in check, its same-origin check or its admin check fails CI.
 */
const ROOT = path.resolve(__dirname, "../../app");

function walk(dir: string, name: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return walk(full, name);
    return entry === name ? [full] : [];
  });
}
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join("/");
const src = (f: string) => readFileSync(f, "utf8");

const routes = walk(path.join(ROOT, "api"), "route.ts");

// The only routes that may be used without being signed in, and why.
const PUBLIC_ROUTES: Record<string, string> = {
  "api/auth/login/route.ts": "logging in",
  "api/auth/register/route.ts": "creating an account",
  "api/auth/verify/route.ts": "verifying an email code",
  "api/auth/resend/route.ts": "asking for a new code",
  "api/auth/forgot/route.ts": "asking for a password reset code",
  "api/auth/reset/route.ts": "using the emailed code to choose a new password",
  "api/auth/logout/route.ts": "clears the caller's own cookie",
  "api/auth/me/route.ts": "answers 401 when signed out",
  "api/health/route.ts": "uptime check, reveals nothing",
};
// Public routes that must at least be rate limited.
const RATE_LIMITED_PUBLIC = [
  "api/auth/login/route.ts",
  "api/auth/register/route.ts",
  "api/auth/verify/route.ts",
  "api/auth/resend/route.ts",
  "api/auth/forgot/route.ts",
  "api/auth/reset/route.ts",
];
// Routes allowed to skip the apiGet wrapper (they set their own headers).
const GET_EXEMPT = ["api/health/route.ts", "api/auth/me/route.ts"];

describe("API routes", () => {
  it("every route except health, me and logout is rate limited, before the body is read", () => {
    const exempt = [
      "api/health/route.ts",
      "api/auth/me/route.ts",
      "api/auth/logout/route.ts",
    ];
    for (const f of routes) {
      if (exempt.includes(rel(f))) continue;
      const s = src(f);
      expect(s, `${rel(f)} must call enforce()`).toMatch(/await enforce\(/);
      const body = s.indexOf("parseBody(request");
      if (body >= 0)
        expect(
          s.indexOf("await enforce("),
          `${rel(f)}: limit before parseBody`,
        ).toBeLessThan(body);
    }
  });

  it("admin routes check the admin role before reading the body", () => {
    for (const f of routes.filter((r) => rel(r).startsWith("api/admin/"))) {
      const s = src(f);
      expect(s, `${rel(f)} must call requireAdmin()`).toMatch(/requireAdmin\(\)/);
      expect(s.indexOf("requireAdmin()")).toBeLessThan(s.indexOf("parseBody(request"));
    }
  });

  it("finds the routes (guards against the scan silently covering nothing)", () => {
    expect(routes.length).toBeGreaterThanOrEqual(20);
    for (const p of Object.keys(PUBLIC_ROUTES)) expect(routes.map(rel)).toContain(p);
  });

  it("every route outside the public list requires a signed-in student", () => {
    for (const f of routes) {
      if (rel(f) in PUBLIC_ROUTES) continue;
      expect(
        src(f),
        `${rel(f)} must call requireCurrentStudent() or requireAdmin()`,
      ).toMatch(/require(CurrentStudent|Admin)\(\)/);
    }
  });

  it("every state-changing handler is wrapped in apiRoute, which enforces the same-origin check", () => {
    for (const f of routes) {
      const s = src(f);
      expect(s, `${rel(f)} must not export an unwrapped function handler`).not.toMatch(
        /export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE)/,
      );
      const wrapped = [
        ...s.matchAll(/export\s+const\s+(POST|PUT|PATCH|DELETE)\s*=\s*apiRoute\(/g),
      ];
      const declared = [...s.matchAll(/export\s+const\s+(POST|PUT|PATCH|DELETE)\b/g)];
      expect(wrapped.length, `${rel(f)}: every handler must be a call to apiRoute`).toBe(
        declared.length,
      );
    }
  });

  it("every read handler is wrapped in apiGet (private, never cached), except the listed ones", () => {
    for (const f of routes) {
      if (GET_EXEMPT.includes(rel(f))) continue;
      const s = src(f);
      expect(s, `${rel(f)} must not export an unwrapped GET`).not.toMatch(
        /export\s+(async\s+)?function\s+GET/,
      );
      const wrapped = [...s.matchAll(/export\s+const\s+GET\s*=\s*apiGet\(/g)];
      const declared = [...s.matchAll(/export\s+const\s+GET\b/g)];
      expect(wrapped.length, `${rel(f)}: GET must be a call to apiGet`).toBe(
        declared.length,
      );
    }
  });

  it("every route that accepts a body validates it with a schema (logout has no body)", () => {
    for (const f of routes) {
      if (!/export\s+const\s+(POST|PUT|PATCH|DELETE)\b/.test(src(f))) continue;
      if (rel(f) === "api/auth/logout/route.ts") continue;
      expect(
        src(f),
        `${rel(f)} must read its body through parseBody(request, schema)`,
      ).toMatch(/parseBody\(\s*request\s*,/);
    }
  });

  it("the signed-in profile endpoint is never cached", () => {
    expect(src(path.join(ROOT, "api/auth/me/route.ts"))).toMatch(/no-store/);
  });

  it("admin routes go through the admin service, which checks the role itself", () => {
    const admin = routes.filter((f) => rel(f).startsWith("api/admin/"));
    expect(admin.length).toBeGreaterThanOrEqual(2);
    for (const f of admin)
      expect(src(f), rel(f)).toMatch(/from "@\/lib\/admin\/service"/);
  });

  it("the public routes that create load are rate limited", () => {
    for (const p of RATE_LIMITED_PUBLIC)
      expect(src(path.join(ROOT, p)), p).toMatch(/enforce\(|RULES\./);
  });

  it("the busy signed-in routes are rate limited", () => {
    for (const p of [
      "api/matches/request/route.ts",
      "api/matches/[id]/route.ts",
      "api/admin/matches/route.ts",
      "api/admin/students/[id]/route.ts",
    ])
      expect(src(path.join(ROOT, p)), p).toMatch(/enforce\(/);
  });

  it("no route reads the student id from the request: the id always comes from the session", () => {
    for (const f of routes) {
      if (rel(f) in PUBLIC_ROUTES) continue;
      expect(src(f), rel(f)).not.toMatch(/studentId\s*:\s*z\./);
      expect(src(f), rel(f)).not.toMatch(/body\.studentId|input\.studentId/);
    }
  });
});

const appPages = walk(path.join(ROOT, "(app)"), "page.tsx");

describe("signed-in pages", () => {
  it("finds the pages", () => {
    expect(appPages.length).toBeGreaterThanOrEqual(10);
  });

  it("every page behind the app layout checks the session itself", () => {
    for (const f of appPages) {
      expect(src(f), `${rel(f)} must check the session`).toMatch(
        /getCurrentStudent\(\)|requireCurrentStudent\(\)|requireAdminPage\(\)/,
      );
    }
  });

  it("every admin page uses the admin guard", () => {
    const admin = appPages.filter((f) => rel(f).startsWith("(app)/admin/"));
    expect(admin.length).toBeGreaterThanOrEqual(5);
    for (const f of admin) expect(src(f), rel(f)).toMatch(/requireAdminPage\(\)/);
  });

  it("the admin layout checks the role before showing anything", () => {
    expect(src(path.join(ROOT, "(app)/admin/layout.tsx"))).toMatch(
      /requireAdminPage\(\)/,
    );
  });
});
