import type { PrismaClient } from "@/generated/prisma/client";
import { claimAlertSlot, getPrefsFor } from "@/lib/profile/prefs-db";
import type { Notifier } from "@/lib/notify";
import { findMatchFeed } from "./service";

/** Only a match at least this good is worth an email. */
export const ALERT_MIN_SCORE = 85;

/**
 * After a student's trip goes live or changes, emails the students it matches STRONGLY, but only
 * those who switched the alert on, and at most one email a day each (`claimAlertSlot`). The email
 * never says who or how well: it only says a strong match is waiting. Partial matches and pairs
 * that already have a request never count. The score is the same from both sides (the pair weight
 * is an average), so the owner's feed gives the other student's score too.
 *
 * Returns how many emails were handed over.
 */
export async function alertStrongMatches(
  db: PrismaClient,
  notify: Notifier,
  ownerId: string,
  tripId: string,
  now: Date = new Date(),
): Promise<number> {
  const feed = await findMatchFeed(db, ownerId, tripId, now);
  if (feed.state !== "READY") return 0;
  const strong = [...feed.suggested, ...feed.others].filter(
    (c) => c.score >= ALERT_MIN_SCORE && !c.partial && !c.status,
  );
  if (strong.length === 0) return 0;

  const trips = await db.trip.findMany({
    where: { id: { in: strong.map((c) => c.tripId) } },
    select: {
      student: { select: { id: true, email: true, name: true, accountStatus: true } },
    },
  });
  const students = new Map(trips.map((t) => [t.student.id, t.student]));
  const prefs = await getPrefsFor(db, [...students.keys()]);

  let sent = 0;
  for (const s of students.values()) {
    if (s.accountStatus !== "ACTIVE" || !prefs.get(s.id)?.notifyNewMatches) continue;
    if (!(await claimAlertSlot(db, s.id, now))) continue;
    try {
      await notify({ type: "STRONG_MATCH", to: [{ email: s.email, name: s.name }] });
      sent++;
    } catch (e) {
      console.error("strong-match email failed", e instanceof Error ? e.message : e);
    }
  }
  return sent;
}
