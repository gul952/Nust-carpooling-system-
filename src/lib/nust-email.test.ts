import { describe, expect, it } from "vitest";
import {
  getAllowedEmailDomains,
  isAllowedEmailDomain,
  normalizeEmail,
  parseNustEmail,
} from "./nust-email";

describe("parseNustEmail", () => {
  it("parses the SEECS sample from the project owner", () => {
    expect(parseNustEmail("gsaleem.bsds24seecs@seecs.edu.pk")).toEqual({
      program: "bsds",
      batch: 2024,
      departmentCode: "SEECS",
      degreeLevel: "BACHELORS",
    });
  });
  it("detects masters and PhD programs", () => {
    expect(parseNustEmail("aali.msee23seecs@seecs.edu.pk")?.degreeLevel).toBe("MASTERS");
    expect(parseNustEmail("aali.phd22seecs@seecs.edu.pk")?.degreeLevel).toBe("MASTERS");
    expect(parseNustEmail("aali.mba24nbs@nust.edu.pk")?.degreeLevel).toBe("MASTERS");
  });
  it("parses other departments written the same way (NBS, S3H)", () => {
    expect(parseNustEmail("sahmed.bba23nbs@nust.edu.pk")?.departmentCode).toBe("NBS");
    expect(parseNustEmail("sahmed.bsec22s3h@nust.edu.pk")?.departmentCode).toBe("S3H");
  });
  it("is case-insensitive", () => {
    expect(parseNustEmail("GSaleem.BSDS24SEECS@SEECS.EDU.PK")?.batch).toBe(2024);
  });
  it("returns null for unrecognised patterns", () => {
    expect(parseNustEmail("ali@seecs.edu.pk")).toBeNull();
    expect(parseNustEmail("ali.khan@nust.edu.pk")).toBeNull();
    expect(parseNustEmail("not-an-email")).toBeNull();
  });
});

describe("isAllowedEmailDomain", () => {
  it("accepts seecs.edu.pk and any nust.edu.pk subdomain", () => {
    expect(isAllowedEmailDomain("a.b@seecs.edu.pk")).toBe(true);
    expect(isAllowedEmailDomain("a.b@nust.edu.pk")).toBe(true);
    expect(isAllowedEmailDomain("a.b@students.nust.edu.pk")).toBe(true);
  });
  it("rejects look-alike and unrelated domains", () => {
    expect(isAllowedEmailDomain("a@gmail.com")).toBe(false);
    expect(isAllowedEmailDomain("a@notnust.edu.pk")).toBe(false);
    expect(isAllowedEmailDomain("a@nust.edu.pk.evil.com")).toBe(false);
    expect(isAllowedEmailDomain("a@evilseecs.edu.pk")).toBe(false);
  });
  it("rejects malformed input", () => {
    expect(isAllowedEmailDomain("@seecs.edu.pk")).toBe(false);
    expect(isAllowedEmailDomain("seecs.edu.pk")).toBe(false);
  });
  it("supports extra domains from configuration", () => {
    expect(getAllowedEmailDomains("nbs.example.pk, S3H.example.pk")).toContain(
      "s3h.example.pk",
    );
    expect(
      isAllowedEmailDomain("a@nbs.example.pk", getAllowedEmailDomains("nbs.example.pk")),
    ).toBe(true);
  });
});

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  A@B.PK ")).toBe("a@b.pk");
  });
});

import { compareEmailWithDetails } from "./nust-email";

describe("compareEmailWithDetails", () => {
  const email = "gsaleem.bsds24seecs@seecs.edu.pk";
  it("has no warnings when everything agrees", () => {
    expect(
      compareEmailWithDetails(email, {
        departmentCode: "SEECS",
        batch: 2024,
        degreeLevel: "BACHELORS",
      }),
    ).toEqual([]);
  });
  it("warns on batch, department and degree mismatches", () => {
    const w = compareEmailWithDetails(email, {
      departmentCode: "NBS",
      batch: 2022,
      degreeLevel: "MASTERS",
    });
    expect(w).toHaveLength(3);
    expect(w.join(" ")).toMatch(/2024.*2022/);
    expect(w.join(" ")).toMatch(/SEECS.*NBS/);
  });
  it("does not warn about department OTHER or unparseable emails", () => {
    expect(compareEmailWithDetails(email, { departmentCode: "OTHER" })).toEqual([]);
    expect(compareEmailWithDetails("ali@nust.edu.pk", { batch: 1999 })).toEqual([]);
  });
});

import { suggestionsFromEmail } from "./nust-email";

describe("suggestionsFromEmail", () => {
  it("returns department, batch and degree level for the owner's real address", () => {
    expect(suggestionsFromEmail("gulwarina.bsds24seecs", ["SEECS", "NBS"])).toEqual({
      departmentCode: "SEECS",
      batch: 2024,
      degreeLevel: "BACHELORS",
    });
  });
  it("omits a department that does not exist in the list", () => {
    expect(suggestionsFromEmail("a.bsds24unknown@x.pk", ["SEECS"])).toEqual({
      batch: 2024,
      degreeLevel: "BACHELORS",
    });
  });
  it("returns null for unrecognised addresses", () => {
    expect(suggestionsFromEmail("ali@nust.edu.pk", ["SEECS"])).toBeNull();
  });
});
