import type { PrismaClient } from "@/generated/prisma/client";
import { isValidRanking } from "@/lib/matching/priorities";

/**
 * The student's match preferences: what matters most (a ranking), when they last looked at
 * Matches, and the opt-in "new strong match" email.
 *
 * These four columns are read and written with plain SQL on purpose. The statements work with any
 * generated client, so this code does not depend on the client having been regenerated after the
 * migration `20261122120000_match_priorities_and_alerts`. Every value goes in as a parameter. Times are passed as ISO text and turned into UTC explicitly, because these columns hold UTC without a zone and the server's own time zone must never shift them.
 */
type Db = Pick<PrismaClient, "$queryRawUnsafe" | "$executeRawUnsafe">;

export type MatchPrefs = {
  /** Factor keys, most important first. Empty = the student never chose (defaults apply). */
  priorities: string[];
  matchesSeenAt: Date | null;
  notifyNewMatches: boolean;
  matchEmailAt: Date | null;
};

type Row = {
  id: string;
  matchPriorities: string[] | null;
  matchesSeenAt: Date | null;
  notifyNewMatches: boolean | null;
  matchEmailAt: Date | null;
};

const SELECT = `SELECT "id", "matchPriorities", "matchesSeenAt", "notifyNewMatches", "matchEmailAt" FROM "Student" WHERE "id" = ANY($1::text[])`;

const toPrefs = (r: Row): MatchPrefs => ({
  priorities: r.matchPriorities ?? [],
  matchesSeenAt: r.matchesSeenAt,
  notifyNewMatches: r.notifyNewMatches ?? false,
  matchEmailAt: r.matchEmailAt,
});

export async function getPrefsFor(
  db: Db,
  ids: string[],
): Promise<Map<string, MatchPrefs>> {
  const map = new Map<string, MatchPrefs>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return map;
  const rows = await db.$queryRawUnsafe<Row[]>(SELECT, unique);
  for (const r of rows) map.set(r.id, toPrefs(r));
  return map;
}

export async function getPrefs(db: Db, id: string): Promise<MatchPrefs> {
  return (
    (await getPrefsFor(db, [id])).get(id) ?? {
      priorities: [],
      matchesSeenAt: null,
      notifyNewMatches: false,
      matchEmailAt: null,
    }
  );
}

/** Saves a ranking (a permutation of the five factors) or clears it with an empty list. */
export async function setPriorities(db: Db, id: string, ranking: string[]) {
  if (ranking.length > 0 && !isValidRanking(ranking)) throw new Error("INVALID_RANKING");
  await db.$executeRawUnsafe(
    `UPDATE "Student" SET "matchPriorities" = $2::text[] WHERE "id" = $1 AND "accountStatus" <> 'REMOVED'`,
    id,
    ranking,
  );
}

export async function setNotifyNewMatches(db: Db, id: string, on: boolean) {
  await db.$executeRawUnsafe(
    `UPDATE "Student" SET "notifyNewMatches" = $2 WHERE "id" = $1 AND "accountStatus" <> 'REMOVED'`,
    id,
    on,
  );
}

export async function markMatchesSeen(db: Db, id: string, now: Date) {
  await db.$executeRawUnsafe(
    `UPDATE "Student" SET "matchesSeenAt" = ($2::timestamptz AT TIME ZONE 'UTC') WHERE "id" = $1`,
    id,
    now.toISOString(),
  );
}

/**
 * Claims the right to send one alert email to this student: succeeds only if none was sent in the
 * last `hours`. Done as one conditional update so two simultaneous trips cannot both send.
 */
export async function claimAlertSlot(db: Db, id: string, now: Date, hours = 24) {
  const since = new Date(now.getTime() - hours * 3_600_000);
  const n = await db.$executeRawUnsafe(
    `UPDATE "Student" SET "matchEmailAt" = ($2::timestamptz AT TIME ZONE 'UTC') WHERE "id" = $1 AND "notifyNewMatches" = true AND ("matchEmailAt" IS NULL OR "matchEmailAt" < ($3::timestamptz AT TIME ZONE 'UTC'))`,
    id,
    now.toISOString(),
    since.toISOString(),
  );
  return n === 1;
}

/**
 * Hands each trip row's student its ranking, so the engine can weigh the pair by what both
 * students said matters. Rows are changed in place.
 */
export async function attachPriorities(
  db: Db,
  rows: { studentId: string; student: object }[],
): Promise<void> {
  const prefs = await getPrefsFor(
    db,
    rows.map((r) => r.studentId),
  );
  for (const r of rows) {
    const p = prefs.get(r.studentId)?.priorities;
    if (p && p.length) (r.student as { matchPriorities?: string[] }).matchPriorities = p;
  }
}
