import { DAYS } from "@/config/app";
import {
  flexFromDb,
  toTimeInput,
  type Day,
  type Direction,
  type Flex,
  type TripInput,
} from "./schedule";

export type DayState = {
  on: boolean;
  going: string;
  leaving: string;
  goingFlex: Flex;
  leavingFlex: Flex;
};
export type TripFormState = {
  role: "OFFER" | "FIND";
  tripType: "REGULAR" | "ONE_TIME";
  direction: Direction;
  days: Record<Day, DayState>;
  event: {
    name: string;
    date: string;
    going: string;
    leaving: string;
    goingFlex: Flex;
    leavingFlex: Flex;
  };
};

const emptyDay = (): DayState => ({
  on: false,
  going: "",
  leaving: "",
  goingFlex: 20,
  leavingFlex: 20,
});

export function emptyFormState(role: "OFFER" | "FIND"): TripFormState {
  return {
    role,
    tripType: "REGULAR",
    direction: "BOTH",
    days: Object.fromEntries(DAYS.map((d) => [d, emptyDay()])) as Record<Day, DayState>,
    event: { name: "", date: "", going: "", leaving: "", goingFlex: 20, leavingFlex: 20 },
  };
}

/**
 * Form state → API payload. Times for a direction the trip does not use are dropped, so
 * switching the direction after typing never causes a confusing validation error.
 */
export function stateToPayload(s: TripFormState): TripInput {
  const wantGoing = s.direction !== "FROM_NUST";
  const wantLeaving = s.direction !== "TO_NUST";
  const times = (x: { going: string; leaving: string }) => ({
    going: wantGoing && x.going ? x.going : null,
    leaving: wantLeaving && x.leaving ? x.leaving : null,
  });
  if (s.tripType === "REGULAR") {
    return {
      role: s.role,
      tripType: "REGULAR",
      direction: s.direction,
      schedule: DAYS.filter((d) => s.days[d].on).map((d) => ({
        day: d,
        ...times(s.days[d]),
        goingFlex: s.days[d].goingFlex,
        leavingFlex: s.days[d].leavingFlex,
      })),
    };
  }
  return {
    role: s.role,
    tripType: "ONE_TIME",
    direction: s.direction,
    event: {
      name: s.event.name,
      date: s.event.date,
      ...times(s.event),
      goingFlex: s.event.goingFlex,
      leavingFlex: s.event.leavingFlex,
    },
  };
}

type TripLike = {
  role: "OFFER" | "FIND";
  tripType: "REGULAR" | "ONE_TIME";
  direction: Direction;
  eventName: string | null;
  eventDate: Date | null;
  schedule: {
    day: Day | null;
    goingMinutes: number | null;
    leavingMinutes: number | null;
    goingFlexMinutes: number | null;
    leavingFlexMinutes: number | null;
  }[];
};

/** Saved trip → form state, for editing. */
export function formStateFromTrip(t: TripLike): TripFormState {
  const state = emptyFormState(t.role);
  state.tripType = t.tripType;
  state.direction = t.direction;
  for (const slot of t.schedule) {
    const fields = {
      going: slot.goingMinutes === null ? "" : toTimeInput(slot.goingMinutes),
      leaving: slot.leavingMinutes === null ? "" : toTimeInput(slot.leavingMinutes),
      goingFlex: slot.goingMinutes === null ? 20 : flexFromDb(slot.goingFlexMinutes),
      leavingFlex:
        slot.leavingMinutes === null ? 20 : flexFromDb(slot.leavingFlexMinutes),
    };
    if (slot.day) state.days[slot.day] = { on: true, ...fields };
    else state.event = { ...state.event, ...fields };
  }
  if (t.tripType === "ONE_TIME") {
    state.event.name = t.eventName ?? "";
    state.event.date = t.eventDate ? t.eventDate.toISOString().slice(0, 10) : "";
  }
  return state;
}
