import { describe, expect, it } from "vitest";
import { closestPlaces, editDistance, parseCoordinates, squash } from "./place-match";

const sectors = ["G-13/1", "G-13/2", "G-10/1", "F-10/1", "I-8/3"].map((name) => ({
  name,
}));

describe("closestPlaces", () => {
  it("ignores case, spaces and punctuation", () => {
    for (const q of ["g13/1", "G 13 1", "g-13-1", "G131"])
      expect(closestPlaces(sectors, q)[0]?.name).toBe("G-13/1");
  });
  it("lists every sector of a block for a partial name, in natural order", () => {
    expect(closestPlaces(sectors, "g13").map((s) => s.name)).toEqual([
      "G-13/1",
      "G-13/2",
    ]);
  });
  it("snaps a small typo to the nearest place", () => {
    const places = [{ name: "Central Library" }, { name: "Exam Center" }];
    expect(closestPlaces(places, "centrall libary")[0]?.name).toBe("Central Library");
    expect(closestPlaces(places, "librery")[0]?.name).toBe("Central Library");
    expect(closestPlaces(places, "exam centre")[0]?.name).toBe("Exam Center");
  });
  it("finds a word inside a name", () => {
    expect(
      closestPlaces([{ name: "Attar Hostels" }, { name: "Gate 1" }], "hostel"),
    ).toEqual([{ name: "Attar Hostels" }]);
  });
  it("returns nothing for text that is not close to anything", () => {
    expect(closestPlaces(sectors, "zzzz")).toEqual([]);
    expect(closestPlaces(sectors, "   ")).toEqual([]);
  });
  it("respects the limit", () => {
    expect(closestPlaces(sectors, "1", 2)).toHaveLength(2);
  });
});

describe("helpers", () => {
  it("squash and editDistance", () => {
    expect(squash("G-13/1")).toBe("g131");
    expect(editDistance("kitten", "sitting")).toBe(3);
    expect(editDistance("", "abc")).toBe(3);
  });
});

describe("parseCoordinates", () => {
  it("reads latitude then longitude in several layouts", () => {
    for (const t of [
      "33.6425, 72.9930",
      "33.6425 72.9930",
      "33.6425;72.9930",
      "33.6425°N, 72.9930°E",
    ])
      expect(parseCoordinates(t)).toEqual({
        point: { lat: 33.6425, lng: 72.993 },
        outside: false,
      });
  });
  it("accepts swapped order when only that order is in the area", () => {
    expect(parseCoordinates("72.9930, 33.6425")).toEqual({
      point: { lat: 33.6425, lng: 72.993 },
      outside: false,
    });
  });
  it("flags valid numbers outside the area", () => {
    expect(parseCoordinates("51.5, -0.12")).toEqual({ point: null, outside: true });
  });
  it("is null for ordinary text", () => {
    expect(parseCoordinates("Saddar")).toBeNull();
    expect(parseCoordinates("G-13/1")).toBeNull();
    expect(parseCoordinates("")).toBeNull();
  });
});
