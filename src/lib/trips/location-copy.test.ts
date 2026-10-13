import { describe, expect, it } from "vitest";
import { campusCopy, homeCopy } from "./location-copy";

const allCopy = (role: "OFFER" | "FIND", dir: "TO_NUST" | "FROM_NUST" | "BOTH") =>
  JSON.stringify(homeCopy(role, dir));

describe("homeCopy is personalised to the side", () => {
  it("never shows the old generic phrasing to anyone", () => {
    for (const role of ["OFFER", "FIND"] as const)
      for (const dir of ["TO_NUST", "FROM_NUST", "BOTH"] as const)
        expect(allCopy(role, dir)).not.toMatch(
          /happy to serve|in addition to the distance above/i,
        );
  });
  it("speaks to a provider about picking students up", () => {
    const c = homeCopy("OFFER", "TO_NUST");
    expect(c.title).toBe("Where can you pick students up?");
    expect(c.radiusLabel).toBe("How far will you drive to pick someone up?");
    expect(c.extraTitle).toBe("Other sectors you can pick students up in");
    expect(c.extraHelp).toMatch(/Students in these sectors can match with you/);
  });
  it("speaks to a seeker about being picked up", () => {
    const c = homeCopy("FIND", "TO_NUST");
    expect(c.title).toBe("Where do you want to be picked up?");
    expect(c.radiusLabel).toBe("How far will you travel to meet your ride?");
    expect(c.extraTitle).toBe("Other sectors you could be picked up in");
    expect(c.extraHelp).toMatch(/Rides serving these sectors/);
  });
  it("switches to dropping off when the trip leaves NUST, and to both for both ways", () => {
    expect(homeCopy("OFFER", "FROM_NUST").title).toBe("Where can you drop students off?");
    expect(homeCopy("FIND", "FROM_NUST").title).toBe(
      "Where do you want to be dropped off?",
    );
    expect(homeCopy("OFFER", "BOTH").title).toBe(
      "Where can you pick up and drop off students?",
    );
    expect(homeCopy("FIND", "BOTH").title).toBe(
      "Where do you want to be picked up and dropped off?",
    );
  });
  it("labels the only-or-radius choice", () => {
    const c = homeCopy("OFFER", "TO_NUST");
    expect(c.onlyLabel).toBe("Only these sectors");
    expect(c.withRadiusLabel("2 km")).toBe("Within 2 km of each");
  });
  it("keeps provider and seeker radius wording different", () => {
    expect(homeCopy("OFFER", "TO_NUST").radiusHint).not.toBe(
      homeCopy("FIND", "TO_NUST").radiusHint,
    );
  });
});

describe("campusCopy", () => {
  it("is personalised too", () => {
    expect(campusCopy("OFFER", "TO_NUST").title).toBe(
      "Where at NUST can you drop students off?",
    );
    expect(campusCopy("OFFER", "FROM_NUST").title).toBe(
      "Where at NUST can you pick students up?",
    );
    expect(campusCopy("FIND", "TO_NUST").title).toBe("Where at NUST are you going?");
    expect(campusCopy("FIND", "FROM_NUST").title).toBe("Where at NUST do you start?");
    expect(campusCopy("FIND", "BOTH").title).toBe("Where at NUST do you go?");
  });
});
