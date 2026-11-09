import { describe, expect, it } from "vitest";
import {
  OPEN_STATUSES,
  StatusError,
  accept,
  cancel,
  canReveal,
  confirm,
  decline,
  newRequest,
  takesSeat,
  type MatchState,
  type MatchStatus,
} from "./status";

const T0 = new Date("2026-11-01T10:00:00Z");
const T1 = new Date("2026-11-01T11:00:00Z");
const P = "provider";
const S = "seeker";

function state(over: Partial<MatchState> = {}): MatchState {
  return {
    status: "REQUEST_SENT",
    source: "STUDENT_REQUESTED",
    requestedById: S,
    providerStudentId: P,
    seekerStudentId: S,
    providerAcceptedAt: null,
    seekerAcceptedAt: T0,
    ...over,
  };
}
const apply = (m: MatchState, patch: object): MatchState => ({ ...m, ...patch });
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof StatusError) return e.code;
    throw e;
  }
  return null;
};

describe("a new request", () => {
  it("starts with only the requester's side accepted", () => {
    expect(newRequest("SEEKER", S, T0)).toMatchObject({
      status: "REQUEST_SENT",
      source: "STUDENT_REQUESTED",
      requestedById: S,
      seekerAcceptedAt: T0,
    });
    expect(newRequest("SEEKER", S, T0)).not.toHaveProperty("providerAcceptedAt");
    expect(newRequest("PROVIDER", P, T0)).toMatchObject({ providerAcceptedAt: T0 });
  });
  it("shows nobody a profile", () => {
    const m = state();
    expect(canReveal(m, P)).toBe(false);
    expect(canReveal(m, S)).toBe(false);
  });
});

describe("accepting", () => {
  it("the recipient accepting confirms the carpool, takes a seat and reveals profiles", () => {
    const m = state();
    const patch = accept(m, P, T1);
    expect(takesSeat(patch)).toBe(true);
    const next = apply(m, patch);
    expect(next.status).toBe("CONFIRMED");
    expect(patch.confirmedAt).toEqual(T1);
    expect(next.providerAcceptedAt).toEqual(T1);
    expect(canReveal(next, P)).toBe(true);
    expect(canReveal(next, S)).toBe(true);
  });
  it("the requester accepting again changes nothing", () => {
    expect(accept(state(), S, T1)).toEqual({});
  });
  it("an admin-created match needs both sides, in either order", () => {
    const m = state({
      status: "PENDING",
      source: "ADMIN_CREATED",
      requestedById: null,
      seekerAcceptedAt: null,
    });
    const first = apply(m, accept(m, S, T0));
    expect(first.status).toBe("PENDING");
    expect(canReveal(first, P)).toBe(false);
    expect(takesSeat(accept(m, S, T0))).toBe(false);
    const second = apply(first, accept(first, P, T1));
    expect(second.status).toBe("CONFIRMED");
    expect(canReveal(second, S)).toBe(true);
  });
  it("a stranger cannot accept, and cannot tell the match exists", () => {
    expect(code(() => accept(state(), "someone-else", T1))).toBe("MATCH_NOT_FOUND");
  });
  it("a declined or cancelled match cannot be accepted", () => {
    expect(code(() => accept(state({ status: "DECLINED" }), P, T1))).toBe("NOT_OPEN");
    expect(code(() => accept(state({ status: "CANCELLED" }), P, T1))).toBe("NOT_OPEN");
  });
});

describe("declining", () => {
  it("only the recipient declines", () => {
    expect(decline(state(), P, T1)).toEqual({ status: "DECLINED", respondedAt: T1 });
    expect(code(() => decline(state(), S, T1))).toBe("CANNOT_DECLINE_OWN");
  });
  it("cannot decline after accepting or once mutual", () => {
    expect(code(() => decline(state({ status: "MUTUALLY_ACCEPTED" }), P, T1))).toBe(
      "NOT_OPEN",
    );
    const m = state({ providerAcceptedAt: T0, status: "PENDING", requestedById: null });
    expect(code(() => decline(m, P, T1))).toBe("CANNOT_DECLINE_OWN");
  });
  it("an admin-suggested pair can be declined by either side", () => {
    const m = state({
      status: "PENDING",
      source: "ADMIN_CREATED",
      requestedById: null,
      seekerAcceptedAt: null,
    });
    expect(decline(m, S, T1).status).toBe("DECLINED");
    expect(decline(m, P, T1).status).toBe("DECLINED");
  });
});

describe("confirming and cancelling", () => {
  const mutual = state({
    status: "MUTUALLY_ACCEPTED",
    providerAcceptedAt: T1,
  });
  it("a row an earlier version left half finished can be finished by either student, never before both accepted", () => {
    expect(confirm(mutual, P, T1)).toEqual({ status: "CONFIRMED", confirmedAt: T1 });
    expect(confirm(mutual, S, T1)).toEqual({ status: "CONFIRMED", confirmedAt: T1 });
    expect(code(() => confirm(state(), P, T1))).toBe("NOT_ACCEPTED");
    expect(code(() => confirm(mutual, "stranger", T1))).toBe("MATCH_NOT_FOUND");
  });
  it("confirming twice changes nothing", () => {
    expect(confirm(apply(mutual, { status: "CONFIRMED" }), P, T1)).toEqual({});
  });
  it("cancelling a confirmed carpool frees the seat; cancelling anything else does not", () => {
    const confirmed = apply(mutual, { status: "CONFIRMED" });
    expect(cancel(confirmed, S, T1).freesSeat).toBe(true);
    expect(cancel(mutual, S, T1).freesSeat).toBe(false);
    expect(cancel(state(), S, T1).freesSeat).toBe(false);
  });
  it("a closed match cannot be cancelled again", () => {
    expect(code(() => cancel(state({ status: "DECLINED" }), S, T1))).toBe("NOT_OPEN");
    expect(code(() => cancel(state({ status: "CANCELLED" }), S, T1))).toBe("NOT_OPEN");
  });
});

describe("invariants over every status, action and actor", () => {
  const statuses: MatchStatus[] = [
    "SYSTEM_SUGGESTED",
    "REQUEST_SENT",
    "PENDING",
    "DECLINED",
    "MUTUALLY_ACCEPTED",
    "CONFIRMED",
    "CANCELLED",
  ];
  const times = [null, T0];
  const actors = [P, S, "stranger"];
  let cases = 0;

  it("holds for every combination", () => {
    for (const status of statuses)
      for (const pa of times)
        for (const sa of times)
          for (const requestedById of [null, P, S])
            for (const actor of actors) {
              const m = state({
                status,
                requestedById,
                providerAcceptedAt: pa,
                seekerAcceptedAt: sa,
              });
              // Only consistent rows can exist (the database refuses the others).
              if (REVEAL(status) && !(pa && sa)) continue;
              for (const [name, run] of [
                ["accept", () => accept(m, actor, T1)],
                ["decline", () => decline(m, actor, T1)],
                ["cancel", () => cancel(m, actor, T1).patch],
                ["confirm", () => confirm(m, actor, T1)],
              ] as const) {
                cases++;
                let patch: object | null = null;
                try {
                  patch = run();
                } catch (e) {
                  expect(e).toBeInstanceOf(StatusError);
                }
                if (actor === "stranger") {
                  expect(patch, `${name} by a stranger`).toBeNull();
                  continue;
                }
                if (!patch) continue;
                const next = apply(m, patch);
                // The privacy gate: mutual or confirmed always means both sides accepted.
                if (REVEAL(next.status))
                  expect(next.providerAcceptedAt && next.seekerAcceptedAt).toBeTruthy();
                // The second accept confirms at once; nothing new ever stops at MUTUALLY_ACCEPTED.
                if (name === "accept" && status !== "MUTUALLY_ACCEPTED")
                  expect(next.status).not.toBe("MUTUALLY_ACCEPTED" as never);
                // Closed matches never reopen.
                if (status === "DECLINED" || status === "CANCELLED")
                  expect(next.status).toBe(status);
                // Nothing starts a match without being open first, except confirm / cancel.
                if (name === "accept" && next.status !== status)
                  expect(OPEN_STATUSES).toContain(status);
              }
            }
    expect(cases).toBeGreaterThan(500);
  });
});

function REVEAL(s: MatchStatus) {
  return s === "MUTUALLY_ACCEPTED" || s === "CONFIRMED";
}
