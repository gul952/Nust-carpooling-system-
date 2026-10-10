import { z } from "zod";
import { DAYS, TIME_FLEXIBILITY_OPTIONS } from "@/config/app";

export type Day = (typeof DAYS)[number];
export type Direction = "TO_NUST" | "FROM_NUST" | "BOTH";
export type Flex = number | "ANY";

export const DAY_LABEL: Record<Day, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
  SUN: "Sunday",
};
export const DAY_SHORT: Record<Day, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
  SUN: "Sun",
};

export const DIRECTION_LABEL: Record<Direction, string> = {
  TO_NUST: "Going to NUST",
  FROM_NUST: "Leaving NUST",
  BOTH: "Both ways",
};

// ───────────── Time and flexibility helpers ─────────────

/** "08:30" → 510. Returns null for anything that is not a valid 24-hour HH:MM time. */
export function parseTime(s: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 510 → "08:30" (value for <input type="time">). */
export function toTimeInput(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 960 → "4:00 PM". */
export function formatMinutes(minutes: number): string {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** API/UI value ↔ database value. "ANY" (as much as possible) is stored as NULL. */
export const FLEX_CHOICES: readonly Flex[] = TIME_FLEXIBILITY_OPTIONS.map((o) =>
  o === null ? "ANY" : o,
);
export const flexToDb = (f: Flex): number | null => (f === "ANY" ? null : f);
export const flexFromDb = (n: number | null): Flex => (n === null ? "ANY" : n);
export function flexLabel(f: Flex): string {
  if (f === "ANY") return "As flexible as possible";
  if (f === 0) return "Exact time";
  return `± ${f} min`;
}

// ───────────── Event dates (Pakistan time, UTC+5, no DST) ─────────────

/** Today's date in Pakistan as YYYY-MM-DD. */
export function todayInPakistan(now: Date): string {
  return new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Returns a message if the event date is unusable, otherwise null. */
export function eventDateProblem(date: string, now: Date): string | null {
  if (!isRealDate(date)) return "Enter a valid date.";
  const today = todayInPakistan(now);
  if (date < today) return "The event date can't be in the past.";
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + 366);
  if (date > limit.toISOString().slice(0, 10))
    return "Choose a date within the next year.";
  return null;
}

// ───────────── Input schema ─────────────

const timeString = z
  .string()
  .refine((v) => parseTime(v) !== null, "Enter a valid time")
  .nullish();

const flexSchema = z
  .union([z.number(), z.literal("ANY")])
  .refine(
    (v) =>
      v === "ANY" || (TIME_FLEXIBILITY_OPTIONS as readonly (number | null)[]).includes(v),
    {
      message: "Choose one of the flexibility options",
    },
  );

const slotShape = {
  going: timeString,
  leaving: timeString,
  goingFlex: flexSchema.default(20),
  leavingFlex: flexSchema.default(20),
};

export type NormalizedSlot = {
  day: Day | null;
  goingMinutes: number | null;
  leavingMinutes: number | null;
  goingFlexMinutes: number | null;
  leavingFlexMinutes: number | null;
};

export type NormalizedTrip = {
  role: "OFFER" | "FIND";
  tripType: "REGULAR" | "ONE_TIME";
  direction: Direction;
  eventName: string | null;
  eventDate: string | null;
  slots: NormalizedSlot[];
};

const baseSchema = z.object({
  role: z.enum(["OFFER", "FIND"]),
  tripType: z.enum(["REGULAR", "ONE_TIME"]),
  direction: z.enum(["TO_NUST", "FROM_NUST", "BOTH"]),
  schedule: z
    .array(z.object({ day: z.enum(DAYS), ...slotShape }))
    .max(7)
    .optional(),
  event: z
    .object({
      name: z.string().trim().min(2, "Enter the event or purpose").max(80),
      date: z.string(),
      ...slotShape,
    })
    .optional(),
});

/**
 * Builds the trip input schema. `now` is injectable so date rules are testable. Rules:
 *  - "Going to NUST" trips have going times only, "Leaving NUST" trips leaving times only,
 *    "Both" trips need at least one of the two on every day used.
 *  - Regular trips need at least one day; days are independent and may be left blank.
 *  - One-time trips need an event name and a real date that is not in the past.
 */
export function makeTripInputSchema(now: () => Date) {
  return baseSchema
    .superRefine((v, ctx) => {
      const check = (
        going: string | null | undefined,
        leaving: string | null | undefined,
        path: (string | number)[],
        who: string,
      ) => {
        const has = { going: !!going, leaving: !!leaving };
        if (v.direction === "TO_NUST") {
          if (!has.going)
            ctx.addIssue({
              code: "custom",
              path,
              message: `${who}: choose a time to travel to NUST.`,
            });
          if (has.leaving)
            ctx.addIssue({
              code: "custom",
              path,
              message: `${who}: remove the leaving time or change the direction.`,
            });
        } else if (v.direction === "FROM_NUST") {
          if (!has.leaving)
            ctx.addIssue({
              code: "custom",
              path,
              message: `${who}: choose a time to leave NUST.`,
            });
          if (has.going)
            ctx.addIssue({
              code: "custom",
              path,
              message: `${who}: remove the going time or change the direction.`,
            });
        } else if (!has.going && !has.leaving) {
          ctx.addIssue({
            code: "custom",
            path,
            message: `${who}: choose a going or leaving time.`,
          });
        }
      };

      if (v.tripType === "REGULAR") {
        if (v.event)
          ctx.addIssue({
            code: "custom",
            path: ["event"],
            message: "Regular trips have no event.",
          });
        const slots = v.schedule ?? [];
        if (slots.length === 0) {
          ctx.addIssue({
            code: "custom",
            path: ["schedule"],
            message: "Choose at least one day.",
          });
        }
        const seen = new Set<string>();
        slots.forEach((s, i) => {
          if (seen.has(s.day))
            ctx.addIssue({
              code: "custom",
              path: ["schedule", i],
              message: `${DAY_LABEL[s.day]} appears twice.`,
            });
          seen.add(s.day);
          check(s.going, s.leaving, ["schedule", i], DAY_LABEL[s.day]);
        });
      } else {
        if (v.schedule?.length)
          ctx.addIssue({
            code: "custom",
            path: ["schedule"],
            message: "One-time trips have no weekly schedule.",
          });
        if (!v.event) {
          ctx.addIssue({
            code: "custom",
            path: ["event"],
            message: "Enter the event details.",
          });
          return;
        }
        const problem = eventDateProblem(v.event.date, now());
        if (problem)
          ctx.addIssue({ code: "custom", path: ["event", "date"], message: problem });
        check(v.event.going, v.event.leaving, ["event"], "Event");
      }
    })
    .transform((v): NormalizedTrip => {
      const toSlot = (
        day: Day | null,
        s: {
          going?: string | null;
          leaving?: string | null;
          goingFlex: Flex;
          leavingFlex: Flex;
        },
      ): NormalizedSlot => {
        const going = s.going ? parseTime(s.going) : null;
        const leaving = s.leaving ? parseTime(s.leaving) : null;
        return {
          day,
          goingMinutes: going,
          leavingMinutes: leaving,
          // Flexibility only means something when there is a time.
          goingFlexMinutes: going === null ? null : flexToDb(s.goingFlex),
          leavingFlexMinutes: leaving === null ? null : flexToDb(s.leavingFlex),
        };
      };
      const regular = v.tripType === "REGULAR";
      return {
        role: v.role,
        tripType: v.tripType,
        direction: v.direction,
        eventName: regular ? null : (v.event?.name ?? null),
        eventDate: regular ? null : (v.event?.date ?? null),
        slots: regular
          ? [...(v.schedule ?? [])]
              .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day))
              .map((s) => toSlot(s.day, s))
          : v.event
            ? [toSlot(null, v.event)]
            : [],
      };
    });
}

export const tripInputSchema = makeTripInputSchema(() => new Date());
export type TripInput = z.input<typeof baseSchema>;

// ───────────── Display ─────────────

type SlotLike = Pick<NormalizedSlot, "day" | "goingMinutes" | "leavingMinutes">;

/**
 * Human summary lines, grouping days that share the same times:
 *  ["Mon, Wed · to NUST 8:00 AM · from NUST 4:00 PM", "Tue · to NUST 8:30 AM"].
 */
export function describeSchedule(slots: SlotLike[]): string[] {
  const groups = new Map<string, { days: Day[]; text: string }>();
  for (const s of [...slots].sort(
    (a, b) => DAYS.indexOf(a.day ?? "MON") - DAYS.indexOf(b.day ?? "MON"),
  )) {
    const parts = [
      s.goingMinutes !== null ? `to NUST ${formatMinutes(s.goingMinutes)}` : null,
      s.leavingMinutes !== null ? `from NUST ${formatMinutes(s.leavingMinutes)}` : null,
    ].filter(Boolean);
    const text = parts.join(" · ");
    const g = groups.get(text) ?? { days: [], text };
    if (s.day) g.days.push(s.day);
    groups.set(text, g);
  }
  return [...groups.values()].map((g) =>
    g.days.length ? `${g.days.map((d) => DAY_SHORT[d]).join(", ")} · ${g.text}` : g.text,
  );
}
