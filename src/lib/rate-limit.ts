import { createHash } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Rate limiting shared by every server instance (the counters live in the database, because
 * serverless hosting gives no shared memory). The key is hashed, so the table never holds a raw
 * IP address or email. If the counter table cannot be reached the limiter FAILS OPEN (it logs and
 * allows the request): protecting availability for real students matters more than a counter.
 */
export type Rule = { name: string; max: number; windowSeconds: number };

const MIN = 60;
const HOUR = 3600;

export const RULES = {
  /** Wrong-password attempts for one email from one address. */
  loginIpEmail: { name: "login-ip-email", max: 8, windowSeconds: 15 * MIN },
  /**
   * Every login attempt from one address (a script trying many emails). Generous on purpose:
   * a whole campus can share one network address, so this only stops obvious floods.
   */
  loginIp: { name: "login-ip", max: 300, windowSeconds: 15 * MIN },
  /** Wrong-password attempts for one email from anywhere (a slow, spread-out attack). */
  loginEmail: { name: "login-email", max: 40, windowSeconds: HOUR },
  register: { name: "register-ip", max: 60, windowSeconds: HOUR },
  verify: { name: "verify-ip", max: 300, windowSeconds: 15 * MIN },
  resend: { name: "resend-ip", max: 60, windowSeconds: HOUR },
  /** Asking for a password reset code, one address. */
  forgotIp: { name: "forgot-ip", max: 60, windowSeconds: HOUR },
  /** Asking for a reset code for one email, from anywhere. Counts every ask, so it looks the same for any email. */
  forgotEmail: { name: "forgot-email", max: 10, windowSeconds: HOUR },
  /** Sending a reset code with a new password, one address (each code also allows only 5 tries). */
  resetIp: { name: "reset-ip", max: 300, windowSeconds: 15 * MIN },
  /** Match requests a signed-in student can send. */
  matchRequest: { name: "match-request", max: 40, windowSeconds: HOUR },
  /** Accept, decline and cancel presses. */
  matchAction: { name: "match-action", max: 120, windowSeconds: HOUR },
  admin: { name: "admin-action", max: 300, windowSeconds: HOUR },
  /** Any other change a signed-in student makes (trips, profile, settings). Far above normal use. */
  studentWrite: { name: "student-write", max: 300, windowSeconds: HOUR },
  /** Reading the match feed, which runs the matching engine, so it costs more than a page. */
  matchFeed: { name: "match-feed", max: 600, windowSeconds: HOUR },
  /**
   * The cheap open routes (health check, "who am I", logout), per address. Very generous because a
   * whole campus can share one address and "who am I" runs on page loads; it only stops floods.
   */
  openIp: { name: "open-ip", max: 3000, windowSeconds: 15 * MIN },
  /** The menu's unread numbers, read about once a minute while a page is open. */
  navCounts: { name: "nav-counts", max: 600, windowSeconds: HOUR },
} satisfies Record<string, Rule>;

export type Verdict = { allowed: boolean; count: number; retryAfterSeconds: number };
const OPEN: Verdict = { allowed: true, count: 0, retryAfterSeconds: 0 };

/** The stored key: rule name plus a salted hash of whatever is being limited. */
export function limitKey(rule: Rule, subject: string): string {
  const salt = process.env.AUTH_SECRET ?? "dev-only-salt";
  const hash = createHash("sha256")
    .update(`${salt}|${rule.name}|${subject}`)
    .digest("hex");
  return `${rule.name}:${hash.slice(0, 40)}`;
}

const stamp = (d: Date) => d.toISOString().replace("Z", "");

async function safely<T>(fallback: T, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.error(
      "rate limiter unavailable, allowing request",
      e instanceof Error ? e.message : e,
    );
    return fallback;
  }
}

const retryIn = (resetAt: Date, now: Date) =>
  Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1000));

/** Counts one event and says whether it is still within the rule. One atomic statement. */
export async function hit(
  db: PrismaClient,
  rule: Rule,
  subject: string,
  now: Date = new Date(),
): Promise<Verdict> {
  return safely(OPEN, async () => {
    const key = limitKey(rule, subject);
    const resetAt = new Date(now.getTime() + rule.windowSeconds * 1000);
    const rows = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
      INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
      VALUES (${key}, 1, ${stamp(resetAt)}::timestamp)
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimitBucket"."resetAt" <= ${stamp(now)}::timestamp
                       THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" <= ${stamp(now)}::timestamp
                         THEN ${stamp(resetAt)}::timestamp ELSE "RateLimitBucket"."resetAt" END
      RETURNING "count", "resetAt"`;
    const row = rows[0];
    // Old rows are removed now and then so the table stays tiny.
    if (Math.random() < 0.02)
      await db.rateLimitBucket.deleteMany({
        where: { resetAt: { lt: new Date(now.getTime() - 24 * HOUR * 1000) } },
      });
    const count = Number(row.count);
    return {
      allowed: count <= rule.max,
      count,
      retryAfterSeconds:
        count <= rule.max
          ? 0
          : retryIn(new Date(`${stamp(new Date(row.resetAt))}Z`), now),
    };
  });
}

/** Looks without counting: is this subject already over the rule? */
export async function peek(
  db: PrismaClient,
  rule: Rule,
  subject: string,
  now: Date = new Date(),
): Promise<Verdict> {
  return safely(OPEN, async () => {
    const row = await db.rateLimitBucket.findUnique({
      where: { key: limitKey(rule, subject) },
    });
    if (!row || row.resetAt.getTime() <= now.getTime()) return OPEN;
    return {
      allowed: row.count < rule.max,
      count: row.count,
      retryAfterSeconds: row.count < rule.max ? 0 : retryIn(row.resetAt, now),
    };
  });
}

/** Forgets a subject (for example after a successful login). */
export async function reset(
  db: PrismaClient,
  rule: Rule,
  subject: string,
): Promise<void> {
  await safely(undefined, async () => {
    await db.rateLimitBucket.deleteMany({ where: { key: limitKey(rule, subject) } });
  });
}

/** The caller's network address as the hosting platform reports it, or "unknown". */
export function clientIp(request: Request): string {
  const h = request.headers;
  const forwarded = h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for") ?? "";
  return forwarded.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
}
