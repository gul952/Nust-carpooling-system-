import { describe, expect, it } from "vitest";
import {
  MAX_RESULTS,
  cleanQuery,
  nominatimUrl,
  parseNominatim,
  searchListed,
  searchOnline,
  type ListedPlace,
} from "./place-search";

const places: ListedPlace[] = [
  { code: "SECTOR_G-13/1", kind: "SECTOR", name: "G-13/1", lat: 33.65, lng: 72.96 },
  { code: "SECTOR_G-13/2", kind: "SECTOR", name: "G-13/2", lat: 33.66, lng: 72.97 },
  {
    code: "DEPT_SEECS",
    kind: "NUST_DEPARTMENT",
    name: "SEECS",
    lat: 33.642,
    lng: 72.989,
  },
  {
    code: "LM_CENTRAL_LIBRARY",
    kind: "NUST_LANDMARK",
    name: "Central Library",
    lat: 33.644,
    lng: 72.991,
  },
  {
    code: "LM_LIB_CAFE",
    kind: "NUST_LANDMARK",
    name: "Library Cafe",
    lat: 33.6441,
    lng: 72.9912,
  },
  {
    code: "LM_HOSTEL_5",
    kind: "NUST_LANDMARK",
    name: "Hostel 5 (Boys)",
    lat: 33.641,
    lng: 72.99,
  },
];

describe("cleanQuery", () => {
  it("trims, collapses spaces and enforces a sensible length", () => {
    expect(cleanQuery("  Saddar   Rawalpindi ")).toBe("Saddar Rawalpindi");
    expect(cleanQuery("ab")).toBeNull();
    expect(cleanQuery("   ")).toBeNull();
    expect(cleanQuery("x".repeat(81))).toBeNull();
    expect(cleanQuery("x".repeat(80))).toHaveLength(80);
  });
});

describe("searching our own places", () => {
  it("finds by any part of the name, case-insensitively, best matches first", () => {
    expect(searchListed(places, "lib").map((p) => p.name)).toEqual([
      "Library Cafe",
      "Central Library",
    ]);
    expect(searchListed(places, "CENTRAL lib").map((p) => p.name)).toEqual([
      "Central Library",
    ]);
    expect(searchListed(places, "g-13").map((p) => p.name)).toEqual(["G-13/1", "G-13/2"]);
    expect(searchListed(places, "hostel").map((p) => p.name)).toEqual([
      "Hostel 5 (Boys)",
    ]);
  });

  it("labels where each place is, and carries its coordinates", () => {
    const [s] = searchListed(places, "seecs");
    expect(s).toMatchObject({
      detail: "NUST school or department",
      lat: 33.642,
      lng: 72.989,
      source: "LIST",
    });
    expect(searchListed(places, "g-13/1")[0].detail).toBe("Islamabad sector");
  });

  it("returns nothing for a too-short or unmatched query, and respects the limit", () => {
    expect(searchListed(places, "ab")).toEqual([]);
    expect(searchListed(places, "zzzz")).toEqual([]);
    expect(searchListed(places, "g-13", 1)).toHaveLength(1);
  });
});

describe("the online search address", () => {
  it("asks OpenStreetMap for Pakistan, biased to Islamabad and Rawalpindi, with a limited answer", () => {
    const url = new URL(nominatimUrl("Saddar Rawalpindi"));
    expect(url.origin).toBe("https://nominatim.openstreetmap.org");
    expect(url.pathname).toBe("/search");
    expect(url.searchParams.get("q")).toBe("Saddar Rawalpindi");
    expect(url.searchParams.get("countrycodes")).toBe("pk");
    expect(url.searchParams.get("format")).toBe("jsonv2");
    expect(url.searchParams.get("viewbox")).toBe("72.6,33.95,73.4,33.35");
    expect(url.searchParams.get("limit")).toBe("10");
  });

  it("refuses to build one for a query that is too short, and escapes anything odd", () => {
    expect(() => nominatimUrl("a")).toThrow();
    const url = new URL(nominatimUrl("a&b=c d"));
    expect(url.searchParams.get("q")).toBe("a&b=c d");
    expect(url.searchParams.get("b")).toBeNull();
  });
});

describe("reading OpenStreetMap's answer", () => {
  const sample = [
    {
      place_id: 1,
      osm_type: "way",
      osm_id: 111,
      lat: "33.6007",
      lon: "73.0679",
      name: "Saddar",
      display_name: "Saddar, Rawalpindi, Punjab, Pakistan",
      address: { suburb: "Saddar", city: "Rawalpindi" },
    },
    {
      place_id: 2,
      osm_type: "node",
      osm_id: 222,
      lat: "33.5651",
      lon: "73.0169",
      display_name: "Commercial Market, Satellite Town, Rawalpindi, Pakistan",
      address: { neighbourhood: "Satellite Town", city: "Rawalpindi" },
    },
  ];

  it("turns rows into places with a short location line", () => {
    const r = parseNominatim(sample);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({
      name: "Saddar",
      detail: "Saddar, Rawalpindi",
      lat: 33.6007,
      lng: 73.0679,
      source: "MAP",
    });
    expect(r[1]).toMatchObject({
      name: "Commercial Market",
      detail: "Satellite Town, Rawalpindi",
    });
  });

  it("drops rows outside the service area, without coordinates, or without a name", () => {
    const bad = [
      { lat: "24.86", lon: "67.0", name: "Karachi spot", display_name: "Karachi" },
      { lat: "x", lon: "y", name: "Broken" },
      { lat: "33.6", lon: "73.0" },
      null,
      "text",
      42,
    ];
    expect(parseNominatim([...bad, sample[0]])).toHaveLength(1);
    expect(parseNominatim(null)).toEqual([]);
    expect(parseNominatim({})).toEqual([]);
    expect(parseNominatim("nope")).toEqual([]);
  });

  it("removes duplicates and limits the list", () => {
    expect(
      parseNominatim([sample[0], sample[0], { ...sample[0], place_id: 9 }]),
    ).toHaveLength(1);
    const many = Array.from({ length: 30 }, (_, i) => ({
      ...sample[0],
      osm_id: i,
      name: `Place ${i}`,
      lat: String(33.6 + i / 1000),
    }));
    expect(parseNominatim(many)).toHaveLength(MAX_RESULTS);
  });

  it("keeps hostile text as plain text for display (React escapes it)", () => {
    const [r] = parseNominatim([{ ...sample[0], name: "<img src=x onerror=alert(1)>" }]);
    expect(r.name).toBe("<img src=x onerror=alert(1)>"); // stored as text, never inserted as HTML
    expect(
      parseNominatim([{ ...sample[0], name: "n".repeat(500) }])[0].name,
    ).toHaveLength(120);
  });
});

describe("one online search", () => {
  const ok = (body: unknown, status = 200) =>
    (async () =>
      new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it("returns results on success", async () => {
    const r = await searchOnline(
      "Saddar",
      undefined,
      ok([
        { lat: "33.6", lon: "73.06", name: "Saddar", display_name: "Saddar, Rawalpindi" },
      ]),
    );
    expect(r.error).toBeNull();
    expect(r.results[0].name).toBe("Saddar");
  });

  it("explains a busy server and an unavailable one, and never throws", async () => {
    expect((await searchOnline("Saddar", undefined, ok({}, 429))).error).toMatch(
      /Too many searches/,
    );
    expect((await searchOnline("Saddar", undefined, ok({}, 500))).error).toMatch(
      /not available/,
    );
    const offline = (async () => {
      throw new TypeError("network down");
    }) as unknown as typeof fetch;
    expect((await searchOnline("Saddar", undefined, offline)).error).toMatch(
      /could not reach/,
    );
  });

  it("treats a cancelled search as silent", async () => {
    const aborted = (async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    }) as unknown as typeof fetch;
    expect(await searchOnline("Saddar", undefined, aborted)).toEqual({
      results: [],
      error: null,
    });
  });

  it("refuses a too-short query without calling the network at all", async () => {
    let called = false;
    const spy = (async () => {
      called = true;
      return new Response("[]");
    }) as unknown as typeof fetch;
    const r = await searchOnline("a", undefined, spy);
    expect(called).toBe(false);
    expect(r.error).toMatch(/at least 3 letters/);
  });
});
