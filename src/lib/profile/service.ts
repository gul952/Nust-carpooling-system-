import type { PrismaClient } from "@/generated/prisma/client";
import { AuthHttpError } from "@/lib/auth/http";
import type { Mode } from "./labels";
import type { UpdateProfileInput } from "./validation";

export class ProfileError extends AuthHttpError {}

async function updateActive(
  db: PrismaClient,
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

/** The student's main choice. Existing trips are kept; later parts decide what the dashboard shows. */
export function setMode(db: PrismaClient, studentId: string, mode: Mode) {
  return updateActive(db, studentId, { mode });
}

/** INACTIVE hides the student from new matching without touching their account or trips. */
export function setAvailability(
  db: PrismaClient,
  studentId: string,
  status: "ACTIVE" | "INACTIVE",
) {
  return updateActive(db, studentId, { accountStatus: status });
}
