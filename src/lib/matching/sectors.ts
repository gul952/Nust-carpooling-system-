import type { PrismaClient } from "@/generated/prisma/client";

export type Sector = { name: string; lat: number; lng: number };

/**
 * The sector list names the area on every card ("G-13/2", "Near F-10"). It is reference data that
 * only changes when the database is re-seeded, yet it used to be read again for every trip on every
 * page. It is kept for a few minutes per database connection instead, which saves one query for each
 * trip on the dashboard and Matches pages and can never show anything private.
 */
const TTL_MS = 10 * 60 * 1000;
const cache = new WeakMap<object, { at: number; rows: Promise<Sector[]> }>();

export function loadSectors(
  db: PrismaClient,
  now: number = Date.now(),
): Promise<Sector[]> {
  const hit = cache.get(db);
  if (hit && now - hit.at < TTL_MS) return hit.rows;
  const rows = db.place
    .findMany({ where: { kind: "SECTOR" }, select: { name: true, lat: true, lng: true } })
    .catch((e: unknown) => {
      cache.delete(db); // never keep a failure
      throw e;
    });
  cache.set(db, { at: now, rows });
  return rows;
}

/** For tests that change the places and expect the change to show at once. */
export function forgetSectors(db: PrismaClient): void {
  cache.delete(db);
}
