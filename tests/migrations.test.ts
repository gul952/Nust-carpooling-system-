import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEPARTMENTS, PLACES } from "../prisma/seed-data";

/**
 * Applies every committed migration to an in-memory Postgres and verifies the
 * schema and database-level integrity rules actually hold.
 */
let db: PGlite;

const migrationsDir = path.resolve(__dirname, "../prisma/migrations");
const migrationSql = readdirSync(migrationsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort()
  .map((name) => readFileSync(path.join(migrationsDir, name, "migration.sql"), "utf8"));

let n = 0;
const id = (p: string) => `${p}${++n}`;

async function addStudent(over: Record<string, unknown> = {}) {
  const sid = id("s");
  const v = {
    id: sid,
    email: `${sid}@seecs.edu.pk`,
    name: "Test",
    departmentCode: "SEECS",
    batch: 2024,
    degreeLevel: "BACHELORS",
    gender: "MALE",
    ...over,
  };
  await db.query(
    `INSERT INTO "Student" ("id","email","name","departmentCode","batch","degreeLevel","gender","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,now())`,
    [v.id, v.email, v.name, v.departmentCode, v.batch, v.degreeLevel, v.gender],
  );
  return v.id as string;
}

async function addTrip(studentId: string, over: Record<string, unknown> = {}) {
  const tid = id("t");
  const v = {
    role: "OFFER",
    tripType: "REGULAR",
    direction: "TO_NUST",
    vehicleType: "CAR",
    totalSeats: 2,
    seatsAvailable: 2,
    vehiclePreference: null,
    fareMin: 400,
    fareMax: 500,
    eventName: null,
    eventDate: null,
    ...over,
  };
  await db.query(
    `INSERT INTO "Trip" ("id","studentId","role","tripType","direction","vehicleType","totalSeats",
       "seatsAvailable","vehiclePreference","fareMin","fareMax","eventName","eventDate","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now())`,
    [
      tid,
      studentId,
      v.role,
      v.tripType,
      v.direction,
      v.vehicleType,
      v.totalSeats,
      v.seatsAvailable,
      v.vehiclePreference,
      v.fareMin,
      v.fareMax,
      v.eventName,
      v.eventDate,
    ],
  );
  return tid;
}

const seekerTrip = (sid: string, over: Record<string, unknown> = {}) =>
  addTrip(sid, {
    role: "FIND",
    vehicleType: null,
    totalSeats: null,
    seatsAvailable: null,
    vehiclePreference: "CAR",
    fareMin: 350,
    fareMax: 450,
    ...over,
  });

async function addMatch(over: Record<string, unknown> = {}) {
  const ps = await addStudent();
  const ss = await addStudent();
  const pt = await addTrip(ps);
  const st = await seekerTrip(ss);
  const v = {
    score: 91,
    status: "SYSTEM_SUGGESTED",
    source: "SYSTEM_SUGGESTED",
    providerStudentId: ps,
    seekerStudentId: ss,
    providerTripId: pt,
    seekerTripId: st,
    providerAcceptedAt: null,
    seekerAcceptedAt: null,
    ...over,
  };
  await db.query(
    `INSERT INTO "Match" ("id","providerTripId","seekerTripId","providerStudentId","seekerStudentId",
       "score","source","status","providerAcceptedAt","seekerAcceptedAt","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())`,
    [
      id("m"),
      v.providerTripId,
      v.seekerTripId,
      v.providerStudentId,
      v.seekerStudentId,
      v.score,
      v.source,
      v.status,
      v.providerAcceptedAt,
      v.seekerAcceptedAt,
    ],
  );
}

beforeAll(async () => {
  db = new PGlite();
  for (const sql of migrationSql) await db.exec(sql);
  await db.exec(`INSERT INTO "Department" ("code","name") VALUES ('SEECS','SEECS')`);
}, 60_000);

afterAll(async () => {
  await db.close();
});

describe("migrations", () => {
  it("apply cleanly and create every table", async () => {
    const r = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1`,
    );
    const names = r.rows.map((x) => x.table_name);
    for (const t of [
      "Student",
      "Trip",
      "ScheduleSlot",
      "TripLocation",
      "Match",
      "Place",
      "Department",
      "Session",
      "EmailVerification",
      "AdminAction",
    ]) {
      expect(names).toContain(t);
    }
  });
});

describe("student rules", () => {
  it("accepts a valid student", async () => {
    await expect(addStudent()).resolves.toBeTruthy();
  });
  it("rejects non-lowercase emails", async () => {
    await expect(addStudent({ email: "Ahmed@seecs.edu.pk" })).rejects.toThrow();
  });
  it("rejects duplicate emails", async () => {
    await addStudent({ email: "dup@seecs.edu.pk" });
    await expect(addStudent({ email: "dup@seecs.edu.pk" })).rejects.toThrow();
  });
  it("rejects an implausible batch year", async () => {
    await expect(addStudent({ batch: 1850 })).rejects.toThrow();
  });
  it("rejects an unknown department", async () => {
    await expect(addStudent({ departmentCode: "NOPE" })).rejects.toThrow();
  });
  it("requires removedAt when REMOVED", async () => {
    const sid = await addStudent();
    await expect(
      db.query(`UPDATE "Student" SET "accountStatus"='REMOVED' WHERE id=$1`, [sid]),
    ).rejects.toThrow();
    await expect(
      db.query(
        `UPDATE "Student" SET "accountStatus"='REMOVED',"removedAt"=now() WHERE id=$1`,
        [sid],
      ),
    ).resolves.toBeTruthy();
  });
});

describe("trip rules", () => {
  it("accepts the plan's provider and seeker example trips", async () => {
    const p = await addStudent({ gender: "FEMALE" });
    const s = await addStudent({ gender: "FEMALE" });
    await expect(addTrip(p)).resolves.toBeTruthy();
    await expect(seekerTrip(s)).resolves.toBeTruthy();
  });
  it("rejects fareMax below fareMin", async () => {
    await expect(
      addTrip(await addStudent(), { fareMin: 500, fareMax: 400 }),
    ).rejects.toThrow();
  });
  it("rejects seatsAvailable above totalSeats", async () => {
    await expect(
      addTrip(await addStudent(), { totalSeats: 2, seatsAvailable: 3 }),
    ).rejects.toThrow();
  });
  it("allows a provider to be Full (0 seats available)", async () => {
    await expect(
      addTrip(await addStudent(), { seatsAvailable: 0 }),
    ).resolves.toBeTruthy();
  });
  it("limits motorbikes to one passenger", async () => {
    const sid = await addStudent();
    await expect(
      addTrip(sid, { vehicleType: "MOTORBIKE", totalSeats: 2, seatsAvailable: 2 }),
    ).rejects.toThrow();
    await expect(
      addTrip(sid, { vehicleType: "MOTORBIKE", totalSeats: 1, seatsAvailable: 1 }),
    ).resolves.toBeTruthy();
  });
  it("rejects an OFFER trip without a vehicle", async () => {
    await expect(addTrip(await addStudent(), { vehicleType: null })).rejects.toThrow();
  });
  it("rejects a FIND trip that carries provider fields", async () => {
    await expect(
      seekerTrip(await addStudent(), { vehicleType: "CAR" }),
    ).rejects.toThrow();
  });
  it("requires an event date for ONE_TIME trips", async () => {
    await expect(addTrip(await addStudent(), { tripType: "ONE_TIME" })).rejects.toThrow();
    await expect(
      addTrip(await addStudent(), {
        tripType: "ONE_TIME",
        eventName: "NUST Concert",
        eventDate: "2026-10-15",
      }),
    ).resolves.toBeTruthy();
  });
  it("rejects event fields on REGULAR trips", async () => {
    await expect(addTrip(await addStudent(), { eventName: "Concert" })).rejects.toThrow();
  });
  it("deletes a student's trips when the student is deleted", async () => {
    const sid = await addStudent();
    const tid = await addTrip(sid);
    await db.query(`DELETE FROM "Student" WHERE id=$1`, [sid]);
    const r = await db.query(`SELECT 1 FROM "Trip" WHERE id=$1`, [tid]);
    expect(r.rows).toHaveLength(0);
  });
});

describe("schedule rules", () => {
  const slot = (
    tripId: string,
    day: string | null,
    g: number | null,
    l: number | null,
    gf: number | null = 20,
  ) =>
    db.query(
      `INSERT INTO "ScheduleSlot" ("id","tripId","day","goingMinutes","leavingMinutes","goingFlexMinutes","leavingFlexMinutes")
       VALUES ($1,$2,$3,$4,$5,$6,$6)`,
      [id("sl"), tripId, day, g, l, gf],
    );
  it("stores a Monday 8:00 to 16:00 slot with null (unlimited) flexibility", async () => {
    const t = await addTrip(await addStudent());
    await expect(slot(t, "MON", 480, 960, null)).resolves.toBeTruthy();
  });
  it("allows a day with only one direction", async () => {
    const t = await addTrip(await addStudent());
    await expect(slot(t, "TUE", 480, null)).resolves.toBeTruthy();
  });
  it("rejects a slot with no times", async () => {
    const t = await addTrip(await addStudent());
    await expect(slot(t, "WED", null, null)).rejects.toThrow();
  });
  it("rejects out-of-range minutes", async () => {
    const t = await addTrip(await addStudent());
    await expect(slot(t, "THU", 1440, null)).rejects.toThrow();
  });
  it("rejects negative flexibility", async () => {
    const t = await addTrip(await addStudent());
    await expect(slot(t, "FRI", 480, null, -5)).rejects.toThrow();
  });
  it("rejects the same day twice on one trip", async () => {
    const t = await addTrip(await addStudent());
    await slot(t, "MON", 480, 960);
    await expect(slot(t, "MON", 500, 960)).rejects.toThrow();
  });
});

describe("location rules", () => {
  const loc = (tripId: string, o: Record<string, unknown>) => {
    const v = {
      role: "PICKUP",
      kind: "NUST_GENERAL",
      placeId: null,
      lat: null,
      lng: null,
      label: null,
      radiusM: 2000,
      ...o,
    };
    return db.query(
      `INSERT INTO "TripLocation" ("id","tripId","role","kind","placeId","lat","lng","label","radiusM")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id("l"), tripId, v.role, v.kind, v.placeId, v.lat, v.lng, v.label, v.radiusM],
    );
  };
  it("accepts NUST-general drop-off", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { role: "DROPOFF" })).resolves.toBeTruthy();
  });
  it("requires a place for sector/gate/department kinds", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { kind: "SECTOR" })).rejects.toThrow();
  });
  it("requires coordinates for map points and a label for custom locations", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { kind: "MAP_POINT" })).rejects.toThrow();
    await expect(
      loc(t, { kind: "MAP_POINT", lat: 33.65, lng: 72.97 }),
    ).resolves.toBeTruthy();
    await expect(loc(t, { kind: "CUSTOM" })).rejects.toThrow();
    await expect(
      loc(t, { kind: "CUSTOM", label: "Near Sitara Market", lat: 33.65, lng: 72.96 }),
    ).resolves.toBeTruthy();
  });
  it("accepts null radius (as much as possible) and rejects negative", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { radiusM: null })).resolves.toBeTruthy();
    await expect(loc(t, { radiusM: -1 })).rejects.toThrow();
  });
  it("rejects impossible coordinates", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { kind: "MAP_POINT", lat: 95, lng: 72 })).rejects.toThrow();
  });
});

describe("match rules and the privacy gate", () => {
  it("accepts a suggested match", async () => {
    await expect(addMatch()).resolves.toBeUndefined();
  });
  it("rejects scores outside 0-100", async () => {
    await expect(addMatch({ score: 101 })).rejects.toThrow();
    await expect(addMatch({ score: -1 })).rejects.toThrow();
  });
  it("rejects matching a student with themselves", async () => {
    const s = await addStudent();
    const pt = await addTrip(s);
    const st = await seekerTrip(s);
    await expect(
      addMatch({
        providerStudentId: s,
        seekerStudentId: s,
        providerTripId: pt,
        seekerTripId: st,
      }),
    ).rejects.toThrow();
  });
  it("cannot be MUTUALLY_ACCEPTED or CONFIRMED unless both sides accepted", async () => {
    const now = new Date().toISOString();
    await expect(addMatch({ status: "MUTUALLY_ACCEPTED" })).rejects.toThrow();
    await expect(
      addMatch({ status: "CONFIRMED", providerAcceptedAt: now }),
    ).rejects.toThrow();
    await expect(
      addMatch({ status: "CONFIRMED", providerAcceptedAt: now, seekerAcceptedAt: now }),
    ).resolves.toBeUndefined();
  });
  it("rejects the same trip pair twice", async () => {
    const ps = await addStudent();
    const ss = await addStudent();
    const pt = await addTrip(ps);
    const st = await seekerTrip(ss);
    const insert = () =>
      db.query(
        `INSERT INTO "Match" ("id","providerTripId","seekerTripId","providerStudentId","seekerStudentId",
           "score","source","status","updatedAt") VALUES ($1,$2,$3,$4,$5,80,'SYSTEM_SUGGESTED','SYSTEM_SUGGESTED',now())`,
        [id("m"), pt, st, ps, ss],
      );
    await insert();
    await expect(insert()).rejects.toThrow();
  });
});

describe("seed data", () => {
  it("inserts into the migrated schema (enums, uniqueness, foreign keys)", async () => {
    for (const d of DEPARTMENTS) {
      await db.query(
        `INSERT INTO "Department" ("code","name") VALUES ($1,$2) ON CONFLICT ("code") DO NOTHING`,
        [d.code, d.name],
      );
    }
    for (const p of PLACES) {
      await db.query(
        `INSERT INTO "Place" ("id","code","kind","name","lat","lng","verified") VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [`seed_${p.code}`, p.code, p.kind, p.name, p.lat, p.lng, p.verified],
      );
    }
    const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM "Place"`);
    expect(r.rows[0].n).toBe(PLACES.length);
  });

  it("lets a trip location reference a seeded NUST landmark (and requires a place for it)", async () => {
    const t = await addTrip(await addStudent());
    const insert = (placeId: string | null) =>
      db.query(
        `INSERT INTO "TripLocation" ("id","tripId","role","kind","placeId") VALUES ($1,$2,'DROPOFF','NUST_LANDMARK',$3)`,
        [id("l"), t, placeId],
      );
    await expect(insert("seed_LM_CENTRAL_LIBRARY")).resolves.toBeTruthy();
    await expect(insert(null)).rejects.toThrow();
  });

  it("lets a trip location reference a seeded sector", async () => {
    const t = await addTrip(await addStudent());
    await expect(
      db.query(
        `INSERT INTO "TripLocation" ("id","tripId","role","kind","placeId","radiusM")
         VALUES ($1,$2,'PICKUP','SECTOR',$3,2000)`,
        [id("l"), t, "seed_SECTOR_G-13/1"],
      ),
    ).resolves.toBeTruthy();
  });
});

describe("draft trips", () => {
  const insertTrip = (studentId: string, v: Record<string, unknown>) => {
    const d = {
      status: "DRAFT",
      role: "OFFER",
      tripType: "REGULAR",
      direction: "TO_NUST",
      vehicleType: null,
      totalSeats: null,
      seatsAvailable: null,
      vehiclePreference: null,
      fareMin: null,
      fareMax: null,
      ...v,
    };
    return db.query(
      `INSERT INTO "Trip" ("id","studentId","role","tripType","direction","status","vehicleType","totalSeats",
         "seatsAvailable","vehiclePreference","fareMin","fareMax","updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now())`,
      [
        id("t"),
        studentId,
        d.role,
        d.tripType,
        d.direction,
        d.status,
        d.vehicleType,
        d.totalSeats,
        d.seatsAvailable,
        d.vehiclePreference,
        d.fareMin,
        d.fareMax,
      ],
    );
  };

  it("allows a bare draft of either role (no vehicle, seats or fare yet)", async () => {
    const s = await addStudent();
    await expect(insertTrip(s, { role: "OFFER" })).resolves.toBeTruthy();
    await expect(insertTrip(s, { role: "FIND" })).resolves.toBeTruthy();
  });

  it("still rejects a draft carrying the other role's fields", async () => {
    const s = await addStudent();
    await expect(insertTrip(s, { role: "FIND", vehicleType: "CAR" })).rejects.toThrow();
    await expect(
      insertTrip(s, { role: "OFFER", vehiclePreference: "CAR" }),
    ).rejects.toThrow();
  });

  it("requires a fare to be both set or both empty, and a valid range", async () => {
    const s = await addStudent();
    await expect(insertTrip(s, { fareMin: 400 })).rejects.toThrow();
    await expect(insertTrip(s, { fareMax: 500 })).rejects.toThrow();
    await expect(insertTrip(s, { fareMin: 500, fareMax: 400 })).rejects.toThrow();
    await expect(insertTrip(s, { fareMin: 400, fareMax: 500 })).resolves.toBeTruthy();
  });

  it("refuses to make an incomplete trip ACTIVE or INACTIVE", async () => {
    const s = await addStudent();
    await expect(insertTrip(s, { status: "ACTIVE", role: "OFFER" })).rejects.toThrow();
    await expect(
      insertTrip(s, { status: "INACTIVE", role: "FIND", vehiclePreference: "CAR" }),
    ).rejects.toThrow(); // no fare
    await expect(
      insertTrip(s, { status: "ACTIVE", role: "OFFER", fareMin: 400, fareMax: 500 }),
    ).rejects.toThrow(); // no vehicle
  });

  it("accepts complete live trips for both roles", async () => {
    const s = await addStudent();
    await expect(
      insertTrip(s, {
        status: "ACTIVE",
        role: "OFFER",
        vehicleType: "CAR",
        totalSeats: 2,
        seatsAvailable: 2,
        fareMin: 400,
        fareMax: 500,
      }),
    ).resolves.toBeTruthy();
    await expect(
      insertTrip(s, {
        status: "ACTIVE",
        role: "FIND",
        vehiclePreference: "EITHER",
        fareMin: 350,
        fareMax: 450,
      }),
    ).resolves.toBeTruthy();
  });

  it("blocks promoting a draft to ACTIVE until it is complete", async () => {
    const s = await addStudent();
    await insertTrip(s, { role: "OFFER" });
    const t = await db.query<{ id: string }>(
      `SELECT id FROM "Trip" WHERE "studentId"=$1 LIMIT 1`,
      [s],
    );
    const tid = t.rows[0].id;
    await expect(
      db.query(`UPDATE "Trip" SET status='ACTIVE' WHERE id=$1`, [tid]),
    ).rejects.toThrow();
    await expect(
      db.query(
        `UPDATE "Trip" SET status='ACTIVE',"vehicleType"='CAR',"totalSeats"=2,"seatsAvailable"=2,"fareMin"=400,"fareMax"=500 WHERE id=$1`,
        [tid],
      ),
    ).resolves.toBeTruthy();
  });
});

describe("location rules for the Part 5 location system", () => {
  const loc = (tripId: string, o: Record<string, unknown>) => {
    const v = {
      role: "PICKUP",
      kind: "SECTOR",
      placeId: "seed_SECTOR_G-13/1",
      lat: null,
      lng: null,
      label: null,
      radiusM: 2000,
      isPrimary: false,
      ...o,
    };
    return db.query(
      `INSERT INTO "TripLocation" ("id","tripId","role","kind","placeId","lat","lng","label","radiusM","isPrimary")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        id("l"),
        tripId,
        v.role,
        v.kind,
        v.placeId,
        v.lat,
        v.lng,
        v.label,
        v.radiusM,
        v.isPrimary,
      ],
    );
  };

  it("allows one primary per trip and role, but not two", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { isPrimary: true })).resolves.toBeTruthy();
    await expect(
      loc(t, { isPrimary: true, placeId: "seed_SECTOR_G-13/2" }),
    ).rejects.toThrow();
    await expect(
      loc(t, { isPrimary: false, placeId: "seed_SECTOR_G-13/2", radiusM: 0 }),
    ).resolves.toBeTruthy();
    await expect(
      loc(t, {
        role: "DROPOFF",
        kind: "NUST_GENERAL",
        placeId: null,
        isPrimary: false,
        radiusM: 0,
      }),
    ).resolves.toBeTruthy();
  });

  it("lets two different trips each have their own primary", async () => {
    const s = await addStudent();
    const [a, b] = [await addTrip(s), await addTrip(s)];
    await expect(loc(a, { isPrimary: true })).resolves.toBeTruthy();
    await expect(loc(b, { isPrimary: true })).resolves.toBeTruthy();
  });

  it("only sectors, map points and custom places can be primary", async () => {
    const t = await addTrip(await addStudent());
    await expect(
      loc(t, { role: "DROPOFF", kind: "NUST_GENERAL", placeId: null, isPrimary: true }),
    ).rejects.toThrow();
    await expect(
      loc(t, {
        role: "DROPOFF",
        kind: "NUST_DEPARTMENT",
        placeId: "seed_DEPT_SEECS",
        isPrimary: true,
      }),
    ).rejects.toThrow();
  });

  it("requires coordinates for map points and custom places", async () => {
    const t = await addTrip(await addStudent());
    await expect(
      loc(t, { kind: "CUSTOM", placeId: null, label: "Sitara Market" }),
    ).rejects.toThrow();
    await expect(
      loc(t, { kind: "MAP_POINT", placeId: null, lat: 33.65 }),
    ).rejects.toThrow();
    await expect(
      loc(t, {
        kind: "MAP_POINT",
        placeId: null,
        lat: 33.65,
        lng: 72.96,
        isPrimary: true,
      }),
    ).resolves.toBeTruthy();
  });

  it("never stores exact coordinates on sector or NUST place rows (privacy)", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { kind: "SECTOR", lat: 33.64, lng: 72.96 })).rejects.toThrow();
    await expect(
      loc(t, {
        role: "DROPOFF",
        kind: "NUST_GATE",
        placeId: "seed_GATE_1",
        lat: 33.64,
        lng: 72.99,
      }),
    ).rejects.toThrow();
    await expect(
      loc(t, {
        role: "DROPOFF",
        kind: "NUST_GENERAL",
        placeId: null,
        lat: 33.64,
        lng: 72.99,
      }),
    ).rejects.toThrow();
  });
});

describe("distance limits (always some flexibility)", () => {
  const loc = (tripId: string, o: Record<string, unknown>) => {
    const v = {
      role: "PICKUP",
      kind: "SECTOR",
      placeId: "seed_SECTOR_G-13/1",
      radiusM: 2000,
      isPrimary: false,
      ...o,
    };
    return db.query(
      `INSERT INTO "TripLocation" ("id","tripId","role","kind","placeId","radiusM","isPrimary") VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id("l"), tripId, v.role, v.kind, v.placeId, v.radiusM, v.isPrimary],
    );
  };

  it("accepts 100 m, 150 m, 30 km, 'as far as needed' (NULL) and 'exactly this place' (0) on extra rows", async () => {
    const t = await addTrip(await addStudent());
    for (const r of [100, 150, 200, 30000, null, 0]) {
      await expect(
        loc(t, { radiusM: r, placeId: "seed_SECTOR_G-13/2" }),
        String(r),
      ).resolves.toBeTruthy();
    }
  });

  it("rejects distances below 100 m or above 30 km", async () => {
    const t = await addTrip(await addStudent());
    for (const r of [1, 50, 99, 30001, 100000]) {
      await expect(loc(t, { radiusM: r }), String(r)).rejects.toThrow();
    }
  });

  it("never lets the anchor point have an exact-only (0) distance", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { isPrimary: true, radiusM: 0 })).rejects.toThrow();
    await expect(loc(t, { isPrimary: true, radiusM: 150 })).resolves.toBeTruthy();
  });

  it("allows an anchor with 'as far as needed' (NULL)", async () => {
    const t = await addTrip(await addStudent());
    await expect(loc(t, { isPrimary: true, radiusM: null })).resolves.toBeTruthy();
  });
});
