import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  setAvailability,
  setMode,
  updateProfile,
  ProfileError,
} from "@/lib/profile/service";
import {
  availabilitySchema,
  modeSchema,
  updateProfileSchema,
} from "@/lib/profile/validation";
import { createTestDb, type TestDb } from "../helpers/test-db";

let tdb: TestDb;
let studentId: string;

beforeAll(async () => {
  tdb = await createTestDb();
}, 60_000);
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
  const s = await tdb.prisma.student.create({
    data: {
      email: "gsaleem.bsds24seecs@seecs.edu.pk",
      name: "Gul Saleem",
      departmentCode: "SEECS",
      batch: 2024,
      degreeLevel: "BACHELORS",
      gender: "MALE",
      emailVerifiedAt: new Date(),
    },
  });
  studentId = s.id;
});

const valid = {
  name: "Gul S. Saleem",
  departmentCode: "nbs",
  batch: "2023",
  degreeLevel: "MASTERS",
};

describe("updateProfile", () => {
  it("updates name, department, batch and degree level", async () => {
    const s = await updateProfile(
      tdb.prisma,
      studentId,
      updateProfileSchema.parse(valid),
    );
    expect(s).toMatchObject({
      name: "Gul S. Saleem",
      departmentCode: "NBS",
      batch: 2023,
      degreeLevel: "MASTERS",
    });
  });

  it("never changes gender, email or role, even if sent", async () => {
    const parsed = updateProfileSchema.parse({
      ...valid,
      gender: "FEMALE",
      email: "x@y.pk",
      role: "ADMIN",
    });
    expect(parsed).not.toHaveProperty("gender");
    await updateProfile(tdb.prisma, studentId, parsed);
    const s = await tdb.prisma.student.findUniqueOrThrow({ where: { id: studentId } });
    expect(s.gender).toBe("MALE");
    expect(s.email).toBe("gsaleem.bsds24seecs@seecs.edu.pk");
    expect(s.role).toBe("STUDENT");
  });

  it("rejects an unknown department", async () => {
    await expect(
      updateProfile(
        tdb.prisma,
        studentId,
        updateProfileSchema.parse({ ...valid, departmentCode: "NOPE" }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_DEPARTMENT", status: 422 });
  });

  it("refuses to modify removed accounts", async () => {
    await tdb.prisma.student.update({
      where: { id: studentId },
      data: { accountStatus: "REMOVED", removedAt: new Date() },
    });
    await expect(
      updateProfile(tdb.prisma, studentId, updateProfileSchema.parse(valid)),
    ).rejects.toBeInstanceOf(ProfileError);
  });

  it("validates input shape", () => {
    expect(updateProfileSchema.safeParse({ ...valid, name: "A" }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ ...valid, batch: 1990 }).success).toBe(false);
    expect(
      updateProfileSchema.safeParse({ ...valid, degreeLevel: "DIPLOMA" }).success,
    ).toBe(false);
  });
});

describe("setMode", () => {
  it("starts unset and can be set to each choice", async () => {
    expect(
      (await tdb.prisma.student.findUniqueOrThrow({ where: { id: studentId } })).mode,
    ).toBeNull();
    for (const mode of ["OFFER", "FIND", "EITHER"] as const) {
      expect((await setMode(tdb.prisma, studentId, mode)).mode).toBe(mode);
    }
  });
  it("rejects unknown modes", () => {
    expect(modeSchema.safeParse({ mode: "DRIVER" }).success).toBe(false);
    expect(modeSchema.safeParse({ mode: "EITHER" }).success).toBe(true);
  });
  it("is not possible for removed accounts", async () => {
    await tdb.prisma.student.update({
      where: { id: studentId },
      data: { accountStatus: "REMOVED", removedAt: new Date() },
    });
    await expect(setMode(tdb.prisma, studentId, "OFFER")).rejects.toBeInstanceOf(
      ProfileError,
    );
  });
});

describe("setAvailability", () => {
  it("pauses and resumes carpool matching without losing the account", async () => {
    expect((await setAvailability(tdb.prisma, studentId, "INACTIVE")).accountStatus).toBe(
      "INACTIVE",
    );
    expect((await setAvailability(tdb.prisma, studentId, "ACTIVE")).accountStatus).toBe(
      "ACTIVE",
    );
  });
  it("cannot be used to make an account REMOVED, or to revive a removed account", async () => {
    expect(availabilitySchema.safeParse({ status: "REMOVED" }).success).toBe(false);
    await tdb.prisma.student.update({
      where: { id: studentId },
      data: { accountStatus: "REMOVED", removedAt: new Date() },
    });
    await expect(setAvailability(tdb.prisma, studentId, "ACTIVE")).rejects.toBeInstanceOf(
      ProfileError,
    );
    const s = await tdb.prisma.student.findUniqueOrThrow({ where: { id: studentId } });
    expect(s.accountStatus).toBe("REMOVED");
  });
  it("only affects the targeted student", async () => {
    const other = await tdb.prisma.student.create({
      data: {
        email: "b.bscs24seecs@seecs.edu.pk",
        name: "B C",
        departmentCode: "SEECS",
        batch: 2024,
        degreeLevel: "BACHELORS",
        gender: "FEMALE",
        emailVerifiedAt: new Date(),
      },
    });
    await setAvailability(tdb.prisma, studentId, "INACTIVE");
    expect(
      (await tdb.prisma.student.findUniqueOrThrow({ where: { id: other.id } }))
        .accountStatus,
    ).toBe("ACTIVE");
  });
});
