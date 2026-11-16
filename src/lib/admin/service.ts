import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { toMatchTrip, type MatchRow } from "@/lib/matching/adapter";
import { findAllMatches, matchTrips } from "@/lib/matching/pair";
import { assertSeekerFree } from "@/lib/matching/requests";
import { bookedSlots } from "@/lib/matching/slots";
import { matchInclude } from "@/lib/matching/service";
import { FINAL_STATUSES } from "@/lib/matching/status";
import type { Notifier } from "@/lib/notify";
import { describeSchedule } from "@/lib/trips/schedule";
import { TripError } from "@/lib/trips/service";

type Db = PrismaClient;
export type AdminActor = { id: string; role: "STUDENT" | "ADMIN" };

export const PAGE_SIZE = 25;
const MAX_TRIPS_FOR_SUGGESTIONS = 600;

/** Every admin function starts here, so a missed page check can never expose admin data. */
export function assertAdmin(
  actor: AdminActor | null | undefined,
): asserts actor is AdminActor {
  if (!actor || actor.role !== "ADMIN")
    throw new TripError(403, "FORBIDDEN", "This area is for administrators.");
}

// ───────────── Profile search ─────────────

const empty = (v: unknown) => (v === "" || v === null || v === undefined ? undefined : v);
const opt = <T extends z.ZodType>(t: T) => z.preprocess(empty, t.optional());

export const profileFilterSchema = z.object({
  q: opt(z.string().trim().max(80)),
  department: opt(z.string().trim().max(20)),
  batch: opt(z.coerce.number().int().min(2000).max(2100)),
  degree: opt(z.enum(["BACHELORS", "MASTERS"])),
  gender: opt(z.enum(["MALE", "FEMALE"])),
  status: opt(z.enum(["ACTIVE", "INACTIVE", "REMOVED"])),
  mode: opt(z.enum(["OFFER", "FIND", "EITHER"])),
  vehicle: opt(z.enum(["CAR", "MOTORBIKE"])),
  tripType: opt(z.enum(["REGULAR", "ONE_TIME"])),
  area: opt(z.string().trim().max(60)),
  page: z.preprocess(empty, z.coerce.number().int().min(1).max(1000).default(1)),
});
export type ProfileFilter = z.infer<typeof profileFilterSchema>;

export type ProfileRow = {
  id: string;
  name: string;
  email: string;
  department: string;
  batch: number;
  degreeLevel: "BACHELORS" | "MASTERS";
  gender: "MALE" | "FEMALE";
  role: "STUDENT" | "ADMIN";
  status: "ACTIVE" | "INACTIVE" | "REMOVED";
  mode: "OFFER" | "FIND" | "EITHER" | null;
  verified: boolean;
  trips: number;
};

export async function searchProfiles(
  db: Db,
  admin: AdminActor,
  filter: ProfileFilter,
): Promise<{ rows: ProfileRow[]; total: number; page: number; pages: number }> {
  assertAdmin(admin);
  const tripWhere: Prisma.TripWhereInput[] = [];
  if (filter.vehicle)
    tripWhere.push({
      OR: [{ vehicleType: filter.vehicle }, { vehiclePreference: filter.vehicle }],
    });
  if (filter.tripType) tripWhere.push({ tripType: filter.tripType });
  if (filter.area)
    tripWhere.push({
      locations: {
        some: { place: { name: { contains: filter.area, mode: "insensitive" } } },
      },
    });

  const where: Prisma.StudentWhereInput = {
    ...(filter.q
      ? {
          OR: [
            { name: { contains: filter.q, mode: "insensitive" } },
            { email: { contains: filter.q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(filter.department ? { departmentCode: filter.department } : {}),
    ...(filter.batch ? { batch: filter.batch } : {}),
    ...(filter.degree ? { degreeLevel: filter.degree } : {}),
    ...(filter.gender ? { gender: filter.gender } : {}),
    ...(filter.status ? { accountStatus: filter.status } : {}),
    ...(filter.mode ? { mode: filter.mode } : {}),
    ...(tripWhere.length ? { trips: { some: { AND: tripWhere } } } : {}),
  };
  const [total, students] = await Promise.all([
    db.student.count({ where }),
    db.student.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (filter.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        departmentCode: true,
        batch: true,
        degreeLevel: true,
        gender: true,
        role: true,
        accountStatus: true,
        mode: true,
        emailVerifiedAt: true,
        _count: { select: { trips: true } },
      },
    }),
  ]);
  return {
    total,
    page: filter.page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: students.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      department: s.departmentCode,
      batch: s.batch,
      degreeLevel: s.degreeLevel,
      gender: s.gender,
      role: s.role,
      status: s.accountStatus,
      mode: s.mode,
      verified: s.emailVerifiedAt !== null,
      trips: s._count.trips,
    })),
  };
}

// ───────────── One profile ─────────────

export type AdminTripView = {
  id: string;
  role: "OFFER" | "FIND";
  status: "DRAFT" | "ACTIVE" | "INACTIVE";
  tripType: "REGULAR" | "ONE_TIME";
  direction: "TO_NUST" | "FROM_NUST" | "BOTH";
  event: string | null;
  schedule: string[];
  pickup: string[];
  dropoff: string[];
  vehicle: string | null;
  seats: string | null;
};

const LOCATION_LABEL: Record<string, string> = {
  NUST_GENERAL: "NUST (anywhere)",
  MAP_POINT: "A map point",
  CUSTOM: "A custom place",
};

/**
 * An administrator reviewing a profile sees identity, status, trips and general areas. Fares,
 * exact map points and custom place names are NOT shown, even here: they are private to the student.
 */
export async function getProfileForAdmin(db: Db, admin: AdminActor, studentId: string) {
  assertAdmin(admin);
  const s = await db.student.findUnique({
    where: { id: studentId },
    include: {
      department: { select: { name: true } },
      trips: {
        orderBy: { createdAt: "desc" },
        include: {
          schedule: true,
          locations: { include: { place: { select: { name: true } } } },
        },
      },
    },
  });
  if (!s) throw new TripError(404, "NOT_FOUND", "Student not found.");
  const matchCounts = await db.match.groupBy({
    by: ["status"],
    where: { OR: [{ providerStudentId: s.id }, { seekerStudentId: s.id }] },
    _count: true,
  });
  const where = (l: { kind: string; place: { name: string } | null }) =>
    l.place?.name ?? LOCATION_LABEL[l.kind] ?? "Somewhere";
  const trips: AdminTripView[] = s.trips.map((t) => ({
    id: t.id,
    role: t.role,
    status: t.status,
    tripType: t.tripType,
    direction: t.direction,
    event: t.tripType === "ONE_TIME" ? t.eventName : null,
    schedule: describeSchedule(t.schedule),
    pickup: [...new Set(t.locations.filter((l) => l.role === "PICKUP").map(where))],
    dropoff: [...new Set(t.locations.filter((l) => l.role === "DROPOFF").map(where))],
    vehicle: t.vehicleType ?? t.vehiclePreference,
    seats:
      t.role === "OFFER" && t.totalSeats !== null
        ? `${t.seatsAvailable} of ${t.totalSeats} free`
        : null,
  }));
  return {
    id: s.id,
    name: s.name,
    email: s.email,
    department: s.department.name,
    batch: s.batch,
    degreeLevel: s.degreeLevel,
    gender: s.gender,
    role: s.role,
    status: s.accountStatus,
    mode: s.mode,
    verified: s.emailVerifiedAt !== null,
    createdAt: s.createdAt.toISOString(),
    removedAt: s.removedAt?.toISOString() ?? null,
    trips,
    matchCounts: Object.fromEntries(matchCounts.map((m) => [m.status, m._count])),
  };
}

// ───────────── Deactivate, remove, restore ─────────────

export type AccountAction = "DEACTIVATE" | "REMOVE" | "RESTORE";

/**
 * Soft actions only: no student record is ever erased. REMOVE signs the student out, pauses their
 * trips and cancels their open and confirmed matches (giving seats back); RESTORE brings the
 * account back as INACTIVE so the student chooses when to appear again. Everything is logged.
 */
export async function changeAccount(
  db: Db,
  admin: AdminActor,
  targetId: string,
  action: AccountAction,
  notify?: Notifier,
  now: Date = new Date(),
): Promise<{ status: "ACTIVE" | "INACTIVE" | "REMOVED" }> {
  assertAdmin(admin);
  if (targetId === admin.id)
    throw new TripError(409, "SELF", "You cannot change your own account here.");
  const target = await db.student.findUnique({ where: { id: targetId } });
  if (!target) throw new TripError(404, "NOT_FOUND", "Student not found.");
  if (target.role === "ADMIN")
    throw new TripError(
      409,
      "ADMIN_TARGET",
      "Administrator accounts cannot be changed here.",
    );

  const from = target.accountStatus;
  let to: "ACTIVE" | "INACTIVE" | "REMOVED";
  if (action === "DEACTIVATE") {
    if (from !== "ACTIVE")
      throw new TripError(409, "NOT_ACTIVE", "This account is not active.");
    to = "INACTIVE";
  } else if (action === "REMOVE") {
    if (from === "REMOVED")
      throw new TripError(409, "ALREADY_REMOVED", "Already removed.");
    to = "REMOVED";
  } else {
    if (from !== "REMOVED")
      throw new TripError(409, "NOT_REMOVED", "This account is not removed.");
    to = "INACTIVE";
  }

  const told: string[] = [];
  await db.$transaction(async (tx) => {
    await tx.student.update({
      where: { id: targetId },
      data: {
        accountStatus: to,
        removedAt: to === "REMOVED" ? now : null,
      },
    });
    if (to === "REMOVED") {
      await tx.session.deleteMany({ where: { studentId: targetId } });
      await tx.trip.updateMany({
        where: { studentId: targetId, status: "ACTIVE" },
        data: { status: "INACTIVE" },
      });
      const open = await tx.match.findMany({
        where: {
          OR: [{ providerStudentId: targetId }, { seekerStudentId: targetId }],
          status: { notIn: [...FINAL_STATUSES] },
        },
      });
      for (const m of open) {
        await tx.match.update({
          where: { id: m.id },
          data: { status: "CANCELLED", cancelledAt: now },
        });
        if (m.status === "CONFIRMED")
          await tx.$executeRaw`UPDATE "Trip" SET "seatsAvailable" = LEAST("seatsAvailable" + 1, "totalSeats") WHERE "id" = ${m.providerTripId}`;
        if (m.status === "MUTUALLY_ACCEPTED" || m.status === "CONFIRMED")
          told.push(
            m.providerStudentId === targetId ? m.seekerStudentId : m.providerStudentId,
          );
      }
    } else if (to === "INACTIVE" && action === "DEACTIVATE") {
      // Their trips stay as they are; an inactive account is simply never matched.
    }
    await tx.adminAction.create({
      data: { adminId: admin.id, targetId, action, meta: { from, to } },
    });
  });

  if (notify && told.length) {
    const people = await db.student.findMany({
      where: { id: { in: told } },
      select: { email: true, name: true },
    });
    try {
      await notify({ type: "CANCELLED", to: people });
    } catch (e) {
      console.error("admin notification failed", e instanceof Error ? e.message : e);
    }
  }
  return { status: to };
}

// ───────────── Suggested pairs, manual pairing ─────────────

export type PairPerson = { id: string; name: string; department: string; batch: number };
export type PairRow = {
  providerTripId: string;
  seekerTripId: string;
  provider: PairPerson;
  seeker: PairPerson;
  score: number;
  /** "SYSTEM_SUGGESTED" when no request exists yet, otherwise the request's status. */
  status: string;
};

async function peopleByTrip(db: Db, trips: { id: string; studentId: string }[]) {
  const ids = [...new Set(trips.map((t) => t.studentId))];
  const students = await db.student.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, departmentCode: true, batch: true },
  });
  const byStudent = new Map(
    students.map((s) => [
      s.id,
      {
        id: s.id,
        name: s.name,
        department: s.departmentCode,
        batch: s.batch,
      } as PairPerson,
    ]),
  );
  return new Map(trips.map((t) => [t.id, byStudent.get(t.studentId)!]));
}

/** The strongest pairs among all active trips, best first. Pairs that were declined or cancelled are left out. */
export async function suggestedPairs(
  db: Db,
  admin: AdminActor,
  opts: { minScore?: number; limit?: number; now?: Date } = {},
): Promise<PairRow[]> {
  assertAdmin(admin);
  const rows = await db.trip.findMany({
    where: {
      status: "ACTIVE",
      student: { accountStatus: "ACTIVE", emailVerifiedAt: { not: null } },
    },
    include: matchInclude,
    orderBy: { createdAt: "asc" },
    take: MAX_TRIPS_FOR_SUGGESTIONS,
  });
  const now = opts.now ?? new Date();
  const trips = rows
    .map((r) => toMatchTrip(r as MatchRow, now))
    .filter((t) => t !== null);
  const pairs = findAllMatches(trips, opts.minScore ?? 70);
  if (pairs.length === 0) return [];
  const people = await peopleByTrip(db, rows);
  const existing = await db.match.findMany({
    where: {
      providerTripId: { in: pairs.map((p) => p.provider.id) },
      seekerTripId: { in: pairs.map((p) => p.seeker.id) },
    },
    select: { providerTripId: true, seekerTripId: true, status: true },
  });
  const statusOf = new Map(
    existing.map((m) => [`${m.providerTripId}:${m.seekerTripId}`, m.status]),
  );
  const out: PairRow[] = [];
  for (const p of pairs) {
    const status = statusOf.get(`${p.provider.id}:${p.seeker.id}`);
    if (status && FINAL_STATUSES.includes(status)) continue;
    out.push({
      providerTripId: p.provider.id,
      seekerTripId: p.seeker.id,
      provider: people.get(p.provider.id)!,
      seeker: people.get(p.seeker.id)!,
      score: p.result.score,
      status: status ?? "SYSTEM_SUGGESTED",
    });
    if (out.length >= (opts.limit ?? 50)) break;
  }
  return out;
}

export type PairPreview = {
  providerTripId: string;
  seekerTripId: string;
  provider: PairPerson;
  seeker: PairPerson;
  existingStatus: string | null;
  result:
    | { match: true; score: number; summary: string[]; explanation: string[] }
    | { match: false; reason: string };
};

const REASON_TEXT: Record<string, string> = {
  WRONG_ROLES: "One trip must offer a ride and the other must look for one.",
  SAME_STUDENT: "Both trips belong to the same student.",
  ACCOUNT_INACTIVE: "One of the accounts is not active.",
  TRIP_INACTIVE: "One of the trips is not active.",
  GENDER: "The students are not in the same gender group.",
  FULL: "The ride has no seats left.",
  FARE_NO_OVERLAP: "Their fare ranges do not overlap.",
  TRIP_TYPE: "One is a regular commute and the other a one-time trip.",
  EVENT_DATE: "The one-time trips are on different dates.",
  NO_COMMON_DIRECTION: "They do not travel in a common direction.",
};

async function loadPair(db: Db, providerTripId: string, seekerTripId: string) {
  const [p, s] = await Promise.all([
    db.trip.findUnique({ where: { id: providerTripId }, include: matchInclude }),
    db.trip.findUnique({ where: { id: seekerTripId }, include: matchInclude }),
  ]);
  if (!p || !s) throw new TripError(404, "NOT_FOUND", "Trip not found.");
  if (p.role !== "OFFER" || s.role !== "FIND")
    throw new TripError(
      422,
      "WRONG_ROLES",
      "Pick one trip that offers a ride and one that looks for a ride.",
    );
  return { p, s };
}

type Computed = {
  providerTripId: string;
  seekerTripId: string;
  provider: PairPerson;
  seeker: PairPerson;
  existingStatus: string | null;
  /** The engine's own result, kept as is so what is stored matches the student-requested path. */
  pair: ReturnType<typeof matchTrips> | null;
};

async function computePair(
  db: Db,
  providerTripId: string,
  seekerTripId: string,
): Promise<Computed> {
  const { p, s } = await loadPair(db, providerTripId, seekerTripId);
  const a = toMatchTrip(p as MatchRow);
  const b = toMatchTrip(s as MatchRow);
  const people = await peopleByTrip(db, [p, s]);
  const existing = await db.match.findUnique({
    where: { providerTripId_seekerTripId: { providerTripId, seekerTripId } },
    select: { status: true },
  });
  return {
    providerTripId,
    seekerTripId,
    provider: people.get(p.id)!,
    seeker: people.get(s.id)!,
    existingStatus: existing?.status ?? null,
    pair: a && b ? matchTrips(a, b) : null,
  };
}

/** The score the engine computes for any two chosen trips, with the reason when they cannot match. */
export async function previewPair(
  db: Db,
  admin: AdminActor,
  providerTripId: string,
  seekerTripId: string,
): Promise<PairPreview> {
  assertAdmin(admin);
  const c = await computePair(db, providerTripId, seekerTripId);
  const r = c.pair;
  const result: PairPreview["result"] = !r
    ? {
        match: false,
        reason: "One of the trips is not finished yet, or its event has already passed.",
      }
    : r.match
      ? {
          match: true,
          score: r.score,
          summary: r.summary,
          explanation: r.explanation.map((l) => (typeof l === "string" ? l : l.text)),
        }
      : {
          match: false,
          reason: REASON_TEXT[r.reason] ?? "These trips cannot be matched.",
        };
  return {
    providerTripId,
    seekerTripId,
    provider: c.provider,
    seeker: c.seeker,
    existingStatus: c.existingStatus,
    result,
  };
}

/**
 * Sends the pairing to BOTH students. The admin never forces a match: the row starts PENDING with
 * neither side accepted, and profiles are revealed only after both accept. Only pairs the engine
 * accepts can be sent, and a pair that declined or cancelled is not pushed on them again.
 */
export async function sendAdminRequest(
  db: Db,
  admin: AdminActor,
  providerTripId: string,
  seekerTripId: string,
  notify?: Notifier,
  now: Date = new Date(),
): Promise<{ matchId: string; score: number }> {
  assertAdmin(admin);
  const c = await computePair(db, providerTripId, seekerTripId);
  if (!c.pair || !c.pair.match)
    throw new TripError(
      422,
      "NOT_A_MATCH",
      c.pair
        ? (REASON_TEXT[c.pair.reason] ?? "These trips cannot be matched.")
        : "One of the trips is not finished yet, or its event has already passed.",
    );
  if (c.existingStatus)
    throw new TripError(
      409,
      "ALREADY_EXISTS",
      FINAL_STATUSES.includes(c.existingStatus as never)
        ? "These students already answered this pairing, so it will not be sent again."
        : "A request between these students already exists.",
    );
  const { score, explanation } = c.pair;
  // The student must not already be booked for the same days and directions.
  const providerTrip = await db.trip.findUnique({
    where: { id: providerTripId },
    select: { eventDate: true },
  });
  await assertSeekerFree(db, {
    seekerStudentId: c.seeker.id,
    slots: bookedSlots(
      c.pair,
      providerTrip?.eventDate?.toISOString().slice(0, 10) ?? null,
    ),
    actorIsSeeker: false,
    now,
  });
  const preview = c;
  let matchId: string;
  try {
    matchId = await db.$transaction(async (tx) => {
      const m = await tx.match.create({
        data: {
          providerTripId,
          seekerTripId,
          providerStudentId: preview.provider.id,
          seekerStudentId: preview.seeker.id,
          score,
          explanation: explanation as unknown as Prisma.InputJsonValue,
          source: "ADMIN_CREATED",
          status: "PENDING",
          requestedAt: now,
        },
      });
      await tx.adminAction.create({
        data: {
          adminId: admin.id,
          targetId: null,
          action: "SEND_MATCH_REQUEST",
          meta: {
            matchId: m.id,
            providerStudentId: preview.provider.id,
            seekerStudentId: preview.seeker.id,
            score,
          },
        },
      });
      return m.id;
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      throw new TripError(
        409,
        "ALREADY_EXISTS",
        "A request between these students already exists.",
      );
    throw e;
  }
  if (notify) {
    const people = await db.student.findMany({
      where: { id: { in: [preview.provider.id, preview.seeker.id] } },
      select: { email: true, name: true },
    });
    try {
      await notify({ type: "SUGGESTED", to: people });
    } catch (e) {
      console.error("admin notification failed", e instanceof Error ? e.message : e);
    }
  }
  return { matchId, score };
}

// ───────────── Overview and lists ─────────────

export async function adminOverview(db: Db, admin: AdminActor) {
  assertAdmin(admin);
  const [byStatus, byMatch, activeTrips] = await Promise.all([
    db.student.groupBy({ by: ["accountStatus"], _count: true }),
    db.match.groupBy({ by: ["status"], _count: true }),
    db.trip.count({ where: { status: "ACTIVE" } }),
  ]);
  return {
    students: Object.fromEntries(
      byStatus.map((s) => [s.accountStatus, s._count]),
    ) as Record<string, number>,
    matches: Object.fromEntries(byMatch.map((m) => [m.status, m._count])) as Record<
      string,
      number
    >,
    activeTrips,
  };
}

export type AdminMatchRow = {
  id: string;
  status: string;
  source: string;
  score: number;
  provider: PairPerson;
  seeker: PairPerson;
  createdAt: string;
  confirmedAt: string | null;
};

export async function listMatchesForAdmin(
  db: Db,
  admin: AdminActor,
  opts: { status?: string; page?: number } = {},
): Promise<{ rows: AdminMatchRow[]; total: number; page: number; pages: number }> {
  assertAdmin(admin);
  const valid = [
    "SYSTEM_SUGGESTED",
    "REQUEST_SENT",
    "PENDING",
    "DECLINED",
    "MUTUALLY_ACCEPTED",
    "CONFIRMED",
    "CANCELLED",
  ];
  const status =
    opts.status && valid.includes(opts.status) ? (opts.status as never) : undefined;
  const page = Math.max(1, Math.min(1000, opts.page ?? 1));
  const where: Prisma.MatchWhereInput = status ? { status } : {};
  const person = {
    select: { id: true, name: true, departmentCode: true, batch: true },
  } as const;
  const [total, rows] = await Promise.all([
    db.match.count({ where }),
    db.match.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        providerTrip: { select: { student: person } },
        seekerTrip: { select: { student: person } },
      },
    }),
  ]);
  const toPerson = (s: {
    id: string;
    name: string;
    departmentCode: string;
    batch: number;
  }): PairPerson => ({
    id: s.id,
    name: s.name,
    department: s.departmentCode,
    batch: s.batch,
  });
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((m) => ({
      id: m.id,
      status: m.status,
      source: m.source,
      score: m.score,
      provider: toPerson(m.providerTrip.student),
      seeker: toPerson(m.seekerTrip.student),
      createdAt: m.createdAt.toISOString(),
      confirmedAt: m.confirmedAt?.toISOString() ?? null,
    })),
  };
}

/** Active trips for the manual-pairing pickers, optionally filtered by the student's name. */
export async function tripsForPicker(
  db: Db,
  admin: AdminActor,
  role: "OFFER" | "FIND",
  q?: string,
) {
  assertAdmin(admin);
  const rows = await db.trip.findMany({
    where: {
      role,
      status: "ACTIVE",
      student: {
        accountStatus: "ACTIVE",
        emailVerifiedAt: { not: null },
        ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      tripType: true,
      eventName: true,
      student: { select: { name: true, departmentCode: true, batch: true } },
    },
  });
  return rows.map((t) => ({
    id: t.id,
    label: `${t.student.name} · ${t.student.departmentCode} ${t.student.batch} · ${
      t.tripType === "ONE_TIME" && t.eventName ? t.eventName : "Regular commute"
    }`,
  }));
}
