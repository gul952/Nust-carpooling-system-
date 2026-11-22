import { describe, expect, it } from "vitest";
import type { AnonymousCard } from "@/lib/matching/cards";
import type { MatchItem } from "@/lib/matching/reveal";
import type { MatchFeed } from "@/lib/matching/service";
import { summarize, visibleSides } from "./summary";

const trip = (id: string, role: "OFFER" | "FIND", over: object = {}) => ({
  id,
  role,
  status: "ACTIVE" as const,
  tripType: "REGULAR" as const,
  eventName: null,
  seatsAvailable: role === "OFFER" ? 2 : null,
  schedule: [{ day: "MON" as const, goingMinutes: 480, leavingMinutes: 960 }],
  ...over,
});
const card = (tripId: string, score: number, status: string | null = null) =>
  ({ tripId, score, status }) as unknown as AnonymousCard;
const feed = (
  tripId: string,
  suggested: AnonymousCard[],
  others: AnonymousCard[] = [],
): MatchFeed => ({
  tripId,
  state: "READY",
  suggested,
  others,
  total: suggested.length + others.length,
});
const item = (
  id: string,
  mySide: "PROVIDER" | "SEEKER",
  status: string,
  accept = false,
  /** Open and not answered by this student. Defaults to "can accept", the usual case. */
  awaitingYou = accept,
): MatchItem =>
  ({
    id,
    mySide,
    status,
    awaitingYou,
    actions: { accept, decline: accept, cancel: true, confirm: false },
  }) as unknown as MatchItem;

describe("which sides a student sees", () => {
  it("follows the choice exactly", () => {
    expect(visibleSides("OFFER")).toEqual(["PROVIDER"]);
    expect(visibleSides("FIND")).toEqual(["SEEKER"]);
    expect(visibleSides("EITHER")).toEqual(["PROVIDER", "SEEKER"]);
    expect(visibleSides(null)).toEqual([]);
  });

  it("hides a side the student switched off, even when it still has trips and requests", () => {
    const trips = [trip("p1", "OFFER"), trip("s1", "FIND")];
    const items = [item("m1", "SEEKER", "CONFIRMED")];
    const out = summarize("OFFER", trips, [feed("s1", [card("y", 80)])], items);
    expect(out.sides.map((s) => s.side)).toEqual(["PROVIDER"]);
    expect(out.sides[0].trips.map((t) => t.id)).toEqual(["p1"]);
    // The hidden side is kept, not deleted: the dashboard says so instead of silently dropping it.
    expect(out.hiddenTrips).toBe(1);
    expect(out.totals.confirmed).toBe(0);
  });

  it("shows both sides again, with their old trips, after switching back to Either", () => {
    const trips = [trip("p1", "OFFER"), trip("s1", "FIND")];
    const out = summarize("EITHER", trips, [], []);
    expect(out.sides.map((s) => s.trips.map((t) => t.id))).toEqual([["p1"], ["s1"]]);
    expect(out.hiddenTrips).toBe(0);
  });
});

describe("requests that can no longer be accepted", () => {
  it("still count as waiting for the student's reply, not as sent by them", () => {
    // Their ride filled up meanwhile: Accept is off, but it is still the student's turn to answer.
    const stale = item("m1", "SEEKER", "REQUEST_SENT", false, true);
    // A request the student sent themselves: it waits for the other student.
    const sent = item("m2", "SEEKER", "REQUEST_SENT", false, false);
    const out = summarize("FIND", [trip("s1", "FIND")], [], [stale, sent]);
    expect(out.sides[0].needsReply).toBe(1);
    expect(out.sides[0].waiting).toBe(1);
    expect(out.totals.needsReply).toBe(1);
  });
});

describe("the summary", () => {
  it("keeps each side's trips, suggestions and requests apart for an Either student", () => {
    const trips = [trip("p1", "OFFER"), trip("s1", "FIND")];
    const feeds = [feed("p1", [card("x", 90)]), feed("s1", [card("y", 80)])];
    const items = [
      item("m1", "PROVIDER", "REQUEST_SENT", true),
      item("m2", "SEEKER", "REQUEST_SENT"),
      item("m3", "SEEKER", "CONFIRMED"),
    ];
    const out = summarize("EITHER", trips, feeds, items);
    const [prov, seek] = out.sides;
    expect(prov.side).toBe("PROVIDER");
    expect(prov.trips.map((t) => t.id)).toEqual(["p1"]);
    expect(prov.suggested.map((s) => s.card.tripId)).toEqual(["x"]);
    expect([prov.needsReply, prov.waiting, prov.confirmed.length]).toEqual([1, 0, 0]);
    expect(seek.trips.map((t) => t.id)).toEqual(["s1"]);
    expect(seek.suggested.map((s) => s.card.tripId)).toEqual(["y"]);
    expect([seek.needsReply, seek.waiting, seek.confirmed.length]).toEqual([0, 1, 1]);
    expect(out.totals).toEqual({ needsReply: 1, confirmed: 1 });
  });

  it("shows one entry per student, with the best score, best first, at most three", () => {
    const trips = [trip("s1", "FIND"), trip("s2", "FIND")];
    const feeds = [
      feed("s1", [card("a", 71), card("b", 95)], [card("c", 60)]),
      feed("s2", [card("a", 88)], [card("d", 50), card("e", 40)]),
    ];
    const [seek] = summarize("FIND", trips, feeds, []).sides;
    expect(seek.suggested.map((s) => [s.card.tripId, s.card.score, s.myTripId])).toEqual([
      ["b", 95, "s1"],
      ["a", 88, "s2"],
      ["c", 60, "s1"],
    ]);
    expect(seek.suggestedTotal).toBe(5);
  });

  it("leaves out students who already have a request in progress", () => {
    const [seek] = summarize(
      "FIND",
      [trip("s1", "FIND")],
      [feed("s1", [card("a", 90, "REQUEST_SENT"), card("b", 80)])],
      [],
    ).sides;
    expect(seek.suggested.map((s) => s.card.tripId)).toEqual(["b"]);
  });

  it("ignores feeds that are not this side's trips", () => {
    const [prov] = summarize(
      "OFFER",
      [trip("p1", "OFFER")],
      [feed("other", [card("a", 90)])],
      [],
    ).sides;
    expect(prov.suggested).toEqual([]);
  });

  it("counts drafts, active trips and full rides", () => {
    const [prov] = summarize(
      "OFFER",
      [
        trip("p1", "OFFER", { seatsAvailable: 0 }),
        trip("p2", "OFFER", { status: "DRAFT" }),
        trip("p3", "OFFER", { status: "INACTIVE" }),
      ],
      [],
      [],
    ).sides;
    expect([prov.activeTrips, prov.draftTrips]).toEqual([1, 1]);
    expect(prov.trips.find((t) => t.id === "p1")?.full).toBe(true);
    expect(prov.trips.find((t) => t.id === "p3")?.full).toBe(false);
  });

  it("names a one-time trip by its event", () => {
    const [prov] = summarize(
      "OFFER",
      [trip("p1", "OFFER", { tripType: "ONE_TIME", eventName: "NUST Concert" })],
      [],
      [],
    ).sides;
    expect(prov.trips[0].title).toBe("NUST Concert");
  });

  it("gives a student with no choice yet nothing to show", () => {
    expect(summarize(null, [], [], []).sides).toEqual([]);
  });
});
