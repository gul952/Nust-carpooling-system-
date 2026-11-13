import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PLACES } from "../../prisma/seed-data";
import { CARD_FIELDS } from "@/lib/matching/cards";
import { findMatchFeed } from "@/lib/matching/service";
import { locationsInputSchema } from "@/lib/trips/locations";
import { makeTripInputSchema } from "@/lib/trips/schedule";
import {
  createTrip,
  setTripLocations,
  setTripStatus,
  setTripVehicleAndFare,
} from "@/lib/trips/service";
import { makeVehicleFareSchema } from "@/lib/trips/vehicle-fare";
import { createTestDb, type TestDb } from "../helpers/test-db";

const tripSchema = makeTripInputSchema(() => new Date("2026-10-10T08:00:00Z"));
let tdb: TestDb;
type Actor = { id: string; mode: "EITHER" };

const SECRET_NAME = "Zubaida Hashmi";
const SECRET_EMAIL = "zhashmi.bsds24seecs@seecs.edu.pk";
const SECRET_PIN = { lat: 33.65421, lng: 72.95873 };
const SECRET_LABEL = "Behind Sitara Market lane 77";

async function student(
  email: string,
  over: Record<string, unknown> = {},
): Promise<Actor> {
  const s = await tdb.prisma.student.create({
    data: {
      email,
      name: "Test Person",
      departmentCode: "SEECS",
      batch: 2024,
      degreeLevel: "BACHELORS",
      gender: "FEMALE",
      emailVerifiedAt: new Date(),
      mode: "EITHER",
      ...over,
    },
  });
  return { id: s.id, mode: "EITHER" };
}

type TripSpec = {
  role: "OFFER" | "FIND";
  direction?: "TO_NUST" | "FROM_NUST" | "BOTH";
  days?: string[];
  going?: string;
  leaving?: string;
  flex?: number | "ANY";
  home?: object;
  campus?: object;
  fare?: [number, number];
  vehicle?: object;
  event?: { name: string; date: string };
  activate?: boolean;
};

async function trip(actor: Actor, spec: TripSpec): Promise<string> {
  const direction = spec.direction ?? "TO_NUST";
  const time = (g?: string, l?: string) => ({
    ...(direction !== "FROM_NUST" ? { going: g ?? "08:00" } : {}),
    ...(direction !== "TO_NUST" ? { leaving: l ?? "16:00" } : {}),
    goingFlex: spec.flex ?? 20,
    leavingFlex: spec.flex ?? 20,
  });
  const input = spec.event
    ? tripSchema.parse({
        role: spec.role,
        tripType: "ONE_TIME",
        direction,
        event: {
          name: spec.event.name,
          date: spec.event.date,
          ...time(spec.going, spec.leaving),
        },
      })
    : tripSchema.parse({
        role: spec.role,
        tripType: "REGULAR",
        direction,
        schedule: (spec.days ?? ["MON"]).map((d) => ({
          day: d,
          ...time(spec.going, spec.leaving),
        })),
      });
  const t = await createTrip(tdb.prisma, actor, input);
  await setTripLocations(
    tdb.prisma,
    actor.id,
    t.id,
    locationsInputSchema.parse({
      home: spec.home ?? {
        anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
        radius: 2000,
      },
      campus: spec.campus ?? { anywhere: true },
    }),
  );
  const fare = spec.fare ?? (spec.role === "OFFER" ? [400, 500] : [350, 450]);
  await setTripVehicleAndFare(
    tdb.prisma,
    actor.id,
    t.id,
    makeVehicleFareSchema(spec.role).parse(
      spec.role === "OFFER"
        ? {
            vehicleType: "CAR",
            seats: 2,
            fareMin: fare[0],
            fareMax: fare[1],
            ...spec.vehicle,
          }
        : {
            vehiclePreference: "CAR",
            fareMin: fare[0],
            fareMax: fare[1],
            ...spec.vehicle,
          },
    ),
  );
  if (spec.activate !== false) await setTripStatus(tdb.prisma, actor.id, t.id, "ACTIVE");
  return t.id;
}

const idsOf = (f: Awaited<ReturnType<typeof findMatchFeed>>) =>
  [...f.suggested, ...f.others].map((c) => c.tripId);

beforeAll(async () => {
  tdb = await createTestDb();
  await tdb.prisma.place.createMany({
    data: PLACES.map((p) => ({
      code: p.code,
      kind: p.kind,
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      verified: p.verified,
    })),
  });
}, 60_000);
afterAll(async () => {
  await tdb.close();
});
beforeEach(async () => {
  await tdb.reset();
});

describe("who appears in a feed", () => {
  it("shows the plan's example pair to each other, from either side", async () => {
    const alice = await student("alice.bscs24seecs@seecs.edu.pk");
    const sara = await student("sara.bscs24seecs@seecs.edu.pk");
    const provider = await trip(alice, {
      role: "OFFER",
      direction: "BOTH",
      days: ["MON", "TUE", "WED", "THU", "FRI"],
      going: "08:00",
      leaving: "16:00",
      home: {
        anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" },
        radius: 2000,
        regions: ["SECTOR_G-13/2"],
      },
      campus: { anywhere: false, places: ["DEPT_SEECS"] },
    });
    const seeker = await trip(sara, {
      role: "FIND",
      direction: "BOTH",
      days: ["MON", "TUE", "WED", "THU", "FRI"],
      going: "08:15",
      leaving: "16:10",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 2000 },
    });
    const forProvider = await findMatchFeed(tdb.prisma, alice.id, provider);
    expect(forProvider.state).toBe("READY");
    expect(idsOf(forProvider)).toEqual([seeker]);
    expect(forProvider.suggested[0].score).toBeGreaterThanOrEqual(85);
    expect(forProvider.suggested[0].compatibleDays).toEqual([
      "MON",
      "TUE",
      "WED",
      "THU",
      "FRI",
    ]);

    const forSeeker = await findMatchFeed(tdb.prisma, sara.id, seeker);
    expect(idsOf(forSeeker)).toEqual([provider]);
  });

  it("never shows the student's own trips, or the same side", async () => {
    const a = await student("a.bscs24seecs@seecs.edu.pk");
    const b = await student("b.bscs24seecs@seecs.edu.pk");
    const mine = await trip(a, { role: "OFFER" });
    await trip(a, { role: "FIND" }); // my own seeker trip
    await trip(b, { role: "OFFER" }); // another provider
    expect(idsOf(await findMatchFeed(tdb.prisma, a.id, mine))).toEqual([]);
  });

  it("hides everyone who fails a hard rule", async () => {
    const me = await student("me.bscs24seecs@seecs.edu.pk");
    const mine = await trip(me, { role: "OFFER" });
    const ok = await trip(await student("ok.bscs24seecs@seecs.edu.pk"), { role: "FIND" });
    await trip(await student("male.bscs24seecs@seecs.edu.pk", { gender: "MALE" }), {
      role: "FIND",
    });
    await trip(await student("paused.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      activate: false,
    }); // draft
    await trip(await student("dear.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      fare: [900, 1000],
    });
    await trip(
      await student("off.bscs24seecs@seecs.edu.pk", { accountStatus: "INACTIVE" }),
      { role: "FIND" },
    );
    await trip(
      await student("gone.bscs24seecs@seecs.edu.pk", {
        accountStatus: "REMOVED",
        removedAt: new Date(),
      }),
      { role: "FIND" },
    );
    await trip(
      await student("unverified.bscs24seecs@seecs.edu.pk", { emailVerifiedAt: null }),
      { role: "FIND" },
    );
    await trip(await student("far.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_I-10" }, radius: 500 },
    });
    await trip(await student("late.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      going: "12:00",
    });
    expect(idsOf(await findMatchFeed(tdb.prisma, me.id, mine))).toEqual([ok]);
  });

  it("hides a provider with no seats left from a seeker", async () => {
    const seeker = await student("s.bscs24seecs@seecs.edu.pk");
    const mine = await trip(seeker, { role: "FIND" });
    const full = await trip(await student("full.bscs24seecs@seecs.edu.pk"), {
      role: "OFFER",
    });
    const open = await trip(await student("open.bscs24seecs@seecs.edu.pk"), {
      role: "OFFER",
    });
    await tdb.prisma.trip.update({ where: { id: full }, data: { seatsAvailable: 0 } });
    expect(idsOf(await findMatchFeed(tdb.prisma, seeker.id, mine))).toEqual([open]);
  });

  it("only matches events on the same date", async () => {
    const a = await student("a.bscs24seecs@seecs.edu.pk");
    const mine = await trip(a, {
      role: "OFFER",
      direction: "FROM_NUST",
      event: { name: "NUST Concert", date: "2026-10-15" },
      leaving: "20:00",
    });
    const same = await trip(await student("s1.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      direction: "FROM_NUST",
      event: { name: "NUST Concert", date: "2026-10-15" },
      leaving: "20:15",
    });
    await trip(await student("s2.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      direction: "FROM_NUST",
      event: { name: "NUST Concert", date: "2026-10-16" },
      leaving: "20:15",
    });
    await trip(await student("s3.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      direction: "FROM_NUST",
      leaving: "20:15",
    }); // a regular trip
    // "Now" is pinned before the event so the test never depends on the real date.
    const feed = await findMatchFeed(
      tdb.prisma,
      a.id,
      mine,
      new Date("2026-10-10T08:00:00Z"),
    );
    expect(idsOf(feed)).toEqual([same]);
    expect(feed.suggested[0].event).toEqual({ name: "NUST Concert", date: "2026-10-15" });
  });
});

describe("states and access", () => {
  it("reports a trip that is not active, and refuses someone else's trip", async () => {
    const a = await student("a.bscs24seecs@seecs.edu.pk");
    const b = await student("b.bscs24seecs@seecs.edu.pk");
    const draft = await trip(a, { role: "OFFER", activate: false });
    expect((await findMatchFeed(tdb.prisma, a.id, draft)).state).toBe("NOT_ACTIVE");
    await expect(findMatchFeed(tdb.prisma, b.id, draft)).rejects.toMatchObject({
      code: "TRIP_NOT_FOUND",
      status: 404,
    });
  });
});

describe("ranking and the two lists", () => {
  it("ranks closer and better-timed students first and splits suggested from the rest", async () => {
    const me = await student("me.bscs24seecs@seecs.edu.pk");
    const mine = await trip(me, {
      role: "OFFER",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 3000 },
    });
    const same = await trip(await student("same.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      going: "08:00",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 500 },
    });
    const near = await trip(await student("near.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      going: "08:10",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/2" }, radius: 1000 },
    });
    const far = await trip(await student("far.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      going: "08:20",
      flex: "ANY",
      home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-11" }, radius: "ANY" },
    });
    const feed = await findMatchFeed(tdb.prisma, me.id, mine);
    expect(idsOf(feed)).toEqual([same, near, far]);
    const scores = [...feed.suggested, ...feed.others].map((c) => c.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    expect(feed.suggested.every((c) => c.score >= 70)).toBe(true);
    expect(feed.others.every((c) => c.score < 70 || feed.suggested.length >= 5)).toBe(
      true,
    );
    expect(feed.total).toBe(3);
  });

  it("limits the suggested list to five", async () => {
    const me = await student("me.bscs24seecs@seecs.edu.pk");
    const mine = await trip(me, { role: "OFFER" });
    for (let i = 0; i < 7; i++)
      await trip(await student(`s${i}.bscs24seecs@seecs.edu.pk`), {
        role: "FIND",
        home: { anchor: { kind: "SECTOR", placeCode: "SECTOR_G-13/1" }, radius: 1000 },
      });
    const feed = await findMatchFeed(tdb.prisma, me.id, mine);
    expect(feed.suggested).toHaveLength(5);
    expect(feed.others).toHaveLength(2);
    expect(feed.total).toBe(7);
  });
});

describe("requests already made (Part 10 creates them)", () => {
  it("shows an open request's status and hides declined or cancelled ones", async () => {
    const me = await student("me.bscs24seecs@seecs.edu.pk");
    const mine = await trip(me, { role: "OFFER" });
    const mk = async (n: string) => {
      const s = await student(`${n}.bscs24seecs@seecs.edu.pk`);
      return { s, t: await trip(s, { role: "FIND" }) };
    };
    const [open, declined, cancelled, none] = [
      await mk("open"),
      await mk("declined"),
      await mk("cancelled"),
      await mk("none"),
    ];
    for (const [x, status] of [
      [open, "REQUEST_SENT"],
      [declined, "DECLINED"],
      [cancelled, "CANCELLED"],
    ] as const) {
      await tdb.prisma.match.create({
        data: {
          providerTripId: mine,
          seekerTripId: x.t,
          providerStudentId: me.id,
          seekerStudentId: x.s.id,
          score: 90,
          source: "STUDENT_REQUESTED",
          status,
        },
      });
    }
    const feed = await findMatchFeed(tdb.prisma, me.id, mine);
    expect(idsOf(feed).sort()).toEqual([open.t, none.t].sort());
    expect(
      [...feed.suggested, ...feed.others].find((c) => c.tripId === open.t)?.status,
    ).toBe("REQUEST_SENT");
    expect(
      [...feed.suggested, ...feed.others].find((c) => c.tripId === none.t)?.status,
    ).toBeNull();
  });
});

describe("PRIVACY: an anonymous card never reveals who the student is", () => {
  async function setup() {
    const me = await student("me.bscs24seecs@seecs.edu.pk");
    const mine = await trip(me, { role: "OFFER" });
    // The other student has a distinctive name, email, pin, custom place name and fare.
    const other = await tdb.prisma.student.create({
      data: {
        email: SECRET_EMAIL,
        name: SECRET_NAME,
        departmentCode: "SEECS",
        batch: 2023,
        degreeLevel: "MASTERS",
        gender: "FEMALE",
        emailVerifiedAt: new Date(),
        mode: "EITHER",
        phone: undefined,
      } as never,
    });
    const otherTrip = await trip(
      { id: other.id, mode: "EITHER" },
      {
        role: "FIND",
        fare: [437, 481],
        home: {
          anchor: {
            kind: "CUSTOM",
            lat: SECRET_PIN.lat,
            lng: SECRET_PIN.lng,
            label: SECRET_LABEL,
          },
          radius: 2000,
          regions: ["SECTOR_G-14"],
        },
      },
    );
    return { me, mine, other, otherTrip };
  }

  it("contains only the approved fields, and nothing private anywhere in the JSON", async () => {
    const { me, mine, other, otherTrip } = await setup();
    const feed = await findMatchFeed(tdb.prisma, me.id, mine);
    const card = [...feed.suggested, ...feed.others].find((c) => c.tripId === otherTrip)!;
    expect(card).toBeTruthy();

    // The exact set of top-level fields.
    expect(Object.keys(card).sort()).toEqual([...CARD_FIELDS].sort());
    expect(Object.keys(card.department).sort()).toEqual(["code", "name"]);
    expect(Object.keys(card.areas).sort()).toEqual(["campus", "home"]);
    expect(Object.keys(card.vehicle).sort()).toEqual([
      "preference",
      "seatsAvailable",
      "type",
    ]);

    // Scan the whole feed as the browser would receive it.
    const json = JSON.stringify(feed);
    for (const secret of [
      SECRET_NAME,
      "Hashmi",
      "Zubaida",
      SECRET_EMAIL,
      "zhashmi",
      other.id,
      SECRET_LABEL,
      "Sitara",
      "lane 77",
    ]) {
      expect(json, `leaked: ${secret}`).not.toContain(secret);
    }
    expect(json).not.toMatch(/33\.654|72\.958|\b437\b|\b481\b/); // pin coordinates and fare values
    expect(json).not.toMatch(
      /passwordHash|fareMin|fareMax|"lat"|"lng"|latitude|longitude|email|phone/i,
    );
  });

  it("shows only the allowed public facts about the other student", async () => {
    const { me, mine, otherTrip } = await setup();
    const feed = await findMatchFeed(tdb.prisma, me.id, mine);
    const card = [...feed.suggested, ...feed.others].find((c) => c.tripId === otherTrip)!;
    expect(card.department).toEqual({ code: "SEECS", name: "SEECS" });
    expect(card.batch).toBe(2023);
    expect(card.degreeLevel).toBe("MASTERS");
    expect(card.role).toBe("FIND");
    expect(card.vehicle).toEqual({ type: null, preference: "CAR", seatsAvailable: null });
  });

  it("turns a pin or custom place into a general sector-level area, never the place name or point", async () => {
    const { me, mine, otherTrip } = await setup();
    const card = [
      ...(await findMatchFeed(tdb.prisma, me.id, mine)).suggested,
      ...(await findMatchFeed(tdb.prisma, me.id, mine)).others,
    ].find((c) => c.tripId === otherTrip)!;
    expect(card.areas.home).toMatch(/^Near G-1[34](\/[1-4])?(, G-14)?$/);
    expect(card.areas.home).toContain("G-14"); // the extra sector is shown at sector level
    expect(card.areas.campus).toBe("Anywhere at NUST");
  });

  it("rounds schedule times to about the nearest five minutes", async () => {
    const me = await student("me.bscs24seecs@seecs.edu.pk");
    const mine = await trip(me, { role: "OFFER", going: "08:00", flex: 30 });
    await trip(await student("o.bscs24seecs@seecs.edu.pk"), {
      role: "FIND",
      going: "08:07",
      flex: 30,
    });
    const card = (await findMatchFeed(tdb.prisma, me.id, mine)).suggested[0];
    expect(card.schedule).toEqual(["Mon · to NUST 8:05 AM"]);
  });

  it("does not expose the viewer's own private data either (only their own trip id is the key)", async () => {
    const me = await student("viewer.bscs24seecs@seecs.edu.pk", {
      name: "Viewer Secretname",
    });
    const mine = await trip(me, { role: "OFFER", fare: [612, 688] });
    await trip(await student("o.bscs24seecs@seecs.edu.pk"), { role: "FIND" });
    const json = JSON.stringify(await findMatchFeed(tdb.prisma, me.id, mine));
    expect(json).not.toMatch(/Viewer|Secretname|viewer\.bscs|\b612\b|\b688\b/);
  });
});
