import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, applyFeedView, feedControls } from "./feed-view";

type C = Parameters<typeof applyFeedView>[0][number] & { id: string };

const card = (id: string, over: Partial<C> = {}): C => ({
  id,
  score: 80,
  strength: "GOOD",
  isNew: false,
  partial: false,
  compatibleDays: ["MON"],
  role: "OFFER",
  vehicle: { type: "CAR", preference: null, seatsAvailable: 2 },
  ...over,
});

const ids = (cards: C[]) => cards.map((c) => c.id);

describe("applyFeedView", () => {
  const cards = [
    card("a", { score: 95, strength: "STRONG" }),
    card("b", {
      score: 70,
      strength: "FAIR",
      isNew: true,
      compatibleDays: ["MON", "TUE", "WED"],
    }),
    card("c", {
      score: 82,
      strength: "GOOD",
      partial: true,
      vehicle: { type: "MOTORBIKE", preference: null, seatsAvailable: 1 },
    }),
  ];

  it("keeps the server's best-first order by default", () => {
    expect(ids(applyFeedView(cards, DEFAULT_VIEW))).toEqual(["a", "c", "b"]);
  });

  it("puts new matches first, then by score", () => {
    expect(ids(applyFeedView(cards, { ...DEFAULT_VIEW, sort: "new" }))).toEqual([
      "b",
      "a",
      "c",
    ]);
  });

  it("sorts by days in common", () => {
    expect(ids(applyFeedView(cards, { ...DEFAULT_VIEW, sort: "days" }))).toEqual([
      "b",
      "a",
      "c",
    ]);
  });

  it("filters by strength", () => {
    expect(ids(applyFeedView(cards, { ...DEFAULT_VIEW, strength: "good" }))).toEqual([
      "a",
      "c",
    ]);
    expect(ids(applyFeedView(cards, { ...DEFAULT_VIEW, strength: "strong" }))).toEqual([
      "a",
    ]);
  });

  it("filters by vehicle and hides partial matches", () => {
    expect(ids(applyFeedView(cards, { ...DEFAULT_VIEW, vehicle: "MOTORBIKE" }))).toEqual([
      "c",
    ]);
    expect(ids(applyFeedView(cards, { ...DEFAULT_VIEW, hidePartial: true }))).toEqual([
      "a",
      "b",
    ]);
  });

  it("never filters riders out by vehicle (they have no vehicle)", () => {
    const riders = [
      card("r", {
        role: "FIND",
        vehicle: { type: null, preference: "CAR", seatsAvailable: null },
      }),
    ];
    expect(ids(applyFeedView(riders, { ...DEFAULT_VIEW, vehicle: "MOTORBIKE" }))).toEqual(
      ["r"],
    );
  });

  it("does not change the list it was given", () => {
    const copy = [...cards];
    applyFeedView(cards, { ...DEFAULT_VIEW, sort: "new" });
    expect(cards).toEqual(copy);
  });
});

describe("feedControls", () => {
  it("shows controls only from three cards, and only the filters that would do something", () => {
    expect(feedControls([card("a"), card("b")]).show).toBe(false);
    const c = feedControls([
      card("a"),
      card("b", { partial: true }),
      card("c", { vehicle: { type: "MOTORBIKE", preference: null, seatsAvailable: 1 } }),
    ]);
    expect(c).toEqual({ show: true, vehicle: true, partial: true, newOnes: false });
  });
});
