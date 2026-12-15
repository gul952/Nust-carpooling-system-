import type { PrismaClient } from "@/generated/prisma/client";
import { expiryCutoff } from "@/lib/matching/expiry";
import { findMatchFeed } from "@/lib/matching/service";
import { OPEN_STATUSES } from "@/lib/matching/status";
import type { Mode } from "@/lib/profile/labels";
import { modeAllows } from "@/lib/profile/mode";

/**
 * The small numbers on the menu, and a fingerprint the Requests page uses to notice changes.
 *
 * - `requests`: open requests waiting for this student's answer (the same rule as "Incoming").
 * - `matches`: matches marked "New" on the Matches page (appeared since the student last looked).
 * - `requestsStamp`: when any of the student's requests or carpools last changed, so an open
 *   Requests page can offer to show the update.
 *
 * Only the sides the student's profile allows are counted, like everywhere else.
 */
export type NavCounts = { requests: number; matches: number; requestsStamp: string };

export async function getNavCounts(
  db: PrismaClient,
  student: { id: string; mode: Mode | null },
  now: Date = new Date(),
): Promise<NavCounts> {
  if (!student.mode) return { requests: 0, matches: 0, requestsStamp: "0" };
  const asProvider = modeAllows(student.mode, "OFFER");
  const asSeeker = modeAllows(student.mode, "FIND");
  const notExpired = {
    OR: [
      { status: { not: "REQUEST_SENT" as const } },
      { source: { not: "STUDENT_REQUESTED" as const } },
      { requestedAt: null },
      { requestedAt: { gte: expiryCutoff(now) } },
    ],
  };

  const [requests, requestsStamp, trips] = await Promise.all([
    db.match.count({
      where: {
        status: { in: [...OPEN_STATUSES] },
        AND: [
          notExpired,
          {
            OR: [
              ...(asProvider
                ? [{ providerStudentId: student.id, providerAcceptedAt: null }]
                : []),
              ...(asSeeker
                ? [{ seekerStudentId: student.id, seekerAcceptedAt: null }]
                : []),
            ],
          },
        ],
      },
    }),
    getRequestsStamp(db, student.id),
    db.trip.findMany({
      where: { studentId: student.id, status: "ACTIVE" },
      select: { id: true, role: true },
    }),
  ]);

  const feeds = await Promise.all(
    trips
      .filter((t) => modeAllows(student.mode, t.role))
      .map((t) => findMatchFeed(db, student.id, t.id, now)),
  );
  const matches = countNew(feeds);

  return { requests, matches, requestsStamp };
}

/**
 * When the student's requests last changed, in milliseconds (as text so it travels as JSON). A
 * page built at stamp A that later sees stamp B > A knows someone else changed something.
 */
export async function getRequestsStamp(
  db: Pick<PrismaClient, "match">,
  studentId: string,
): Promise<string> {
  const latest = await db.match.findFirst({
    where: { OR: [{ providerStudentId: studentId }, { seekerStudentId: studentId }] },
    orderBy: { updatedAt: "desc" },
    select: { updatedAt: true },
  });
  return String(latest?.updatedAt.getTime() ?? 0);
}

/** How many cards in these feeds are marked "New". */
export const countNew = (
  feeds: { suggested: { isNew: boolean }[]; others: { isNew: boolean }[] }[],
): number =>
  feeds.reduce(
    (n, f) => n + [...f.suggested, ...f.others].filter((c) => c.isNew).length,
    0,
  );
