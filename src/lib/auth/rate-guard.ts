import type { PrismaClient } from "@/generated/prisma/client";
import { hit, peek, type Rule } from "@/lib/rate-limit";
import { AuthError } from "./service";

/** Counts the request and refuses it (429 with a wait time) when the rule is already used up. */
export async function enforce(
  db: PrismaClient,
  rule: Rule,
  subject: string,
): Promise<void> {
  const v = await hit(db, rule, subject);
  if (!v.allowed) throw new AuthError("RATE_LIMITED", v.retryAfterSeconds);
}

/** Refuses the request when the rule is already used up, without counting this one. */
export async function enforcePeek(
  db: PrismaClient,
  rule: Rule,
  subject: string,
): Promise<void> {
  const v = await peek(db, rule, subject);
  if (!v.allowed) throw new AuthError("RATE_LIMITED", v.retryAfterSeconds);
}
