import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RULES, clientIp, hit, limitKey, peek, reset, type Rule } from "@/lib/rate-limit";
import { createTestDb, type TestDb } from "../helpers/test-db";

let tdb: TestDb;
beforeAll(async () => {
  tdb = await createTestDb();
});
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
});

const rule: Rule = { name: "test-rule", max: 3, windowSeconds: 60 };
const T0 = new Date("2026-11-11T10:00:00Z");
const at = (sec: number) => new Date(T0.getTime() + sec * 1000);

describe("counting", () => {
  it("allows up to the maximum, then refuses with a wait time", async () => {
    const v = [];
    for (let i = 0; i < 5; i++) v.push(await hit(tdb.prisma, rule, "a", T0));
    expect(v.map((x) => x.allowed)).toEqual([true, true, true, false, false]);
    expect(v.map((x) => x.count)).toEqual([1, 2, 3, 4, 5]);
    expect(v[3].retryAfterSeconds).toBe(60);
    expect((await hit(tdb.prisma, rule, "a", at(45))).retryAfterSeconds).toBe(15);
  });

  it("starts a fresh window once the old one ends", async () => {
    for (let i = 0; i < 4; i++) await hit(tdb.prisma, rule, "a", T0);
    expect((await hit(tdb.prisma, rule, "a", at(59))).allowed).toBe(false);
    const fresh = await hit(tdb.prisma, rule, "a", at(61));
    expect(fresh).toMatchObject({ allowed: true, count: 1 });
  });

  it("keeps different subjects and different rules apart", async () => {
    for (let i = 0; i < 4; i++) await hit(tdb.prisma, rule, "a", T0);
    expect((await hit(tdb.prisma, rule, "b", T0)).allowed).toBe(true);
    expect((await hit(tdb.prisma, { ...rule, name: "other" }, "a", T0)).allowed).toBe(
      true,
    );
  });

  it("counts correctly when many requests arrive at the same moment", async () => {
    const runs = await Promise.all(
      Array.from({ length: 20 }, () => hit(tdb.prisma, rule, "burst", T0)),
    );
    expect(runs.filter((r) => r.allowed)).toHaveLength(3);
    expect(Math.max(...runs.map((r) => r.count))).toBe(20);
  });
});

describe("peek and reset", () => {
  it("peek never counts, and blocks only once the maximum is reached", async () => {
    for (let i = 0; i < 5; i++)
      expect((await peek(tdb.prisma, rule, "p", T0)).allowed).toBe(true);
    expect(await tdb.prisma.rateLimitBucket.count()).toBe(0);
    for (let i = 0; i < 3; i++) await hit(tdb.prisma, rule, "p", T0);
    expect((await peek(tdb.prisma, rule, "p", T0)).allowed).toBe(false);
    expect((await peek(tdb.prisma, rule, "p", at(120))).allowed).toBe(true); // window over
  });

  it("reset forgets a subject", async () => {
    for (let i = 0; i < 4; i++) await hit(tdb.prisma, rule, "r", T0);
    await reset(tdb.prisma, rule, "r");
    expect((await hit(tdb.prisma, rule, "r", T0)).count).toBe(1);
  });
});

describe("what is stored", () => {
  it("never holds the raw address or email", async () => {
    await hit(tdb.prisma, rule, "203.0.113.9|ali@seecs.edu.pk", T0);
    const keys = (await tdb.prisma.rateLimitBucket.findMany())
      .map((r) => r.key)
      .join(" ");
    expect(keys).not.toContain("203.0.113.9");
    expect(keys).not.toContain("ali@");
    expect(keys).toContain("test-rule:");
    expect(limitKey(rule, "x")).not.toBe(limitKey(rule, "y"));
  });
});

describe("when the counter table cannot be reached", () => {
  it("allows the request instead of locking students out", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = {
      $queryRaw: async () => {
        throw new Error("relation does not exist");
      },
      rateLimitBucket: {
        findUnique: async () => {
          throw new Error("relation does not exist");
        },
        deleteMany: async () => {
          throw new Error("relation does not exist");
        },
      },
    } as never;
    expect((await hit(broken, rule, "a", T0)).allowed).toBe(true);
    expect((await peek(broken, rule, "a", T0)).allowed).toBe(true);
    await expect(reset(broken, rule, "a")).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("the rules and the caller's address", () => {
  it("has sensible limits for every protected action", () => {
    for (const r of Object.values(RULES)) {
      expect(r.max).toBeGreaterThan(0);
      expect(r.windowSeconds).toBeGreaterThanOrEqual(60);
    }
    // A real student mistyping a password a few times must not be locked out.
    expect(RULES.loginIpEmail.max).toBeGreaterThanOrEqual(5);
    expect(RULES.loginIpEmail.max).toBeLessThanOrEqual(10);
  });

  it("takes the first address the platform reports", () => {
    const req = (h: Record<string, string>) => new Request("http://x", { headers: h });
    expect(clientIp(req({ "x-vercel-forwarded-for": "1.1.1.1, 2.2.2.2" }))).toBe(
      "1.1.1.1",
    );
    expect(clientIp(req({ "x-forwarded-for": " 3.3.3.3 ,4.4.4.4" }))).toBe("3.3.3.3");
    expect(clientIp(req({ "x-real-ip": "5.5.5.5" }))).toBe("5.5.5.5");
    expect(clientIp(req({}))).toBe("unknown");
  });
});
