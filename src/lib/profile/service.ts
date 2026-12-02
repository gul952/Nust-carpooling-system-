import type { PrismaClient } from "@/generated/prisma/client";
import { AuthHttpError } from "@/lib/auth/http";
import { expireStaleRequests } from "@/lib/matching/expiry";
import { OPEN_STATUSES, REVEAL_STATUSES } from "@/lib/matching/status";
import type { Mode } from "./labels";
import { closedRoles, type TripRole } from "./mode";
import type { UpdateProfileInput } from "./validation";

export class ProfileError extends AuthHttpError {}

async function updateActive(
  db: Pick<PrismaClient, "student">,
  studentId: string,
  data: Parameters<PrismaClient["student"]["updateMany"]>[0]["data"],
) {
  // REMOVED accounts can never be modified through the profile.
  const result = await db.student.updateMany({
    where: { id: studentId, accountStatus: { not: "REMOVED" } },
    data,
  });
  if (result.count === 0) throw new ProfileError(404, "NOT_FOUND", "Account not found.");
  return db.student.findUniqueOrThrow({ where: { id: studentId } });
}

export async function updateProfile(
  db: PrismaClient,
  studentId: string,
  input: UpdateProfileInput,
) {
  const department = await db.department.findUnique({
    where: { code: input.departmentCode },
  });
  if (!department)
    throw new ProfileError(422, "INVALID_DEPARTMENT", "Choose a valid department.");
  return updateActive(db, studentId, {
    name: input.name,
    departmentCode: input.departmentCode,
    batch: input.batch,
    degreeLevel: input.degreeLevel,
  });
}

/**
 * The student's main choice. Trips on a side the new choice closes are kept but switched off:
 * nobody can find them, and they leave the dashboard and My trips (choosing "Either" again brings
 * them back). Requests still waiting on those trips are withdrawn, so nothing stays pending that the
 * student can no longer see. Carpools both students already agreed to are left alone: they stay in
 * Requests until the student withdraws them. Returns how many waiting requests were withdrawn.
 */
export async function setMode(
  db: PrismaClient,
  studentId: string,
  mode: Mode,
  now: Date = new Date(),
): Promise<{ mode: Mode; withdrawn: number }> {
  return db.$transaction(async (tx) => {
    await updateActive(tx, studentId, { mode });
    let withdrawn = 0;
    for (const role of closedRoles(mode)) {
      const res = await tx.match.updateMany({
        where: {
          status: { in: [...OPEN_STATUSES] },
          ...(role === "OFFER"
            ? { providerStudentId: studentId }
            : { seekerStudentId: studentId }),
        },
        data: { status: "CANCELLED", cancelledAt: now },
      });
      withdrawn += res.count;
    }
    return { mode, withdrawn };
  });
}

/** What closing each side would affect, so the profile can warn before the student switches. */
export type ModeImpact = Record<
  TripRole,
  { trips: number; open: number; agreed: number }
>;

export async function getModeImpact(
  db: PrismaClient,
  studentId: string,
  now: Date = new Date(),
): Promise<ModeImpact> {
  await expireStaleRequests(db, studentId, now);
  const [trips, matches] = await Promise.all([
    db.trip.findMany({ where: { studentId }, select: { role: true } }),
    db.match.findMany({
      where: {
        OR: [{ providerStudentId: studentId }, { seekerStudentId: studentId }],
        status: { in: [...OPEN_STATUSES, ...REVEAL_STATUSES] },
      },
      select: { status: true, providerStudentId: true },
    }),
  ]);
  const impact: ModeImpact = {
    OFFER: { trips: 0, open: 0, agreed: 0 },
    FIND: { trips: 0, open: 0, agreed: 0 },
  };
  for (const t of trips) impact[t.role].trips += 1;
  for (const m of matches) {
    const role: TripRole = m.providerStudentId === studentId ? "OFFER" : "FIND";
    if ((OPEN_STATUSES as readonly string[]).includes(m.status)) impact[role].open += 1;
    else impact[role].agreed += 1;
  }
  return impact;
}

/** Saves the map animation choice on the account (on or off). */
export async function setMotion(db: PrismaClient, studentId: string, on: boolean) {
  await updateActive(db, studentId, { motionOn: on });
  return { motion: on ? ("on" as const) : ("off" as const) };
}

/** INACTIVE hides the student from new matching without touching their account or trips. */
export function setAvailability(
  db: PrismaClient,
  studentId: string,
  status: "ACTIVE" | "INACTIVE",
) {
  return updateActive(db, studentId, { accountStatus: status });
}
