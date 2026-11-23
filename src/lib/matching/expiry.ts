import type { PrismaClient } from "@/generated/prisma/client";

/** An unanswered request is dropped after this many days, which frees the pair to be asked again. */
export const REQUEST_TTL_DAYS = 7;
/** Most unanswered requests one trip can have out at a time, so nobody can spray requests at everyone. */
export const MAX_OPEN_REQUESTS_PER_TRIP = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The moment before which an unanswered request counts as expired. */
export const expiryCutoff = (now: Date): Date =>
  new Date(now.getTime() - REQUEST_TTL_DAYS * DAY_MS);

/**
 * Removes this student's unanswered requests older than the limit. Only student-started requests
 * that nobody has answered (REQUEST_SENT) are touched: confirmed carpools, declined or cancelled
 * pairs and anything an administrator created are left alone. Deleting the row is what frees the
 * pair, because a pair can only have one row. It is safe to run any number of times.
 */
export async function expireStaleRequests(
  db: Pick<PrismaClient, "match">,
  studentId: string,
  now: Date = new Date(),
): Promise<number> {
  const res = await db.match.deleteMany({
    where: {
      status: "REQUEST_SENT",
      source: "STUDENT_REQUESTED",
      requestedAt: { lt: expiryCutoff(now) },
      OR: [{ providerStudentId: studentId }, { seekerStudentId: studentId }],
    },
  });
  return res.count;
}
