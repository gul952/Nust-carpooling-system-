import { describe, expect, it } from "vitest";
import { parseIdText } from "./id-ocr";

describe("parseIdText", () => {
  it("extracts name, department and batch from a typical card", () => {
    const text = `NATIONAL UNIVERSITY OF SCIENCES & TECHNOLOGY
STUDENT IDENTITY CARD
GUL SALEEM
School of Electrical Engineering and Computer Science
BS Data Science
Batch: 2024`;
    expect(parseIdText(text)).toEqual({
      name: "Gul Saleem",
      departmentCode: "SEECS",
      batch: 2024,
    });
  });

  it("prefers an explicit Name: label", () => {
    const r = parseIdText("Name: AHMED KHAN\nSEECS\nSession 2023");
    expect(r.name).toBe("Ahmed Khan");
    expect(r.departmentCode).toBe("SEECS");
    expect(r.batch).toBe(2023);
  });

  it("reads a two-digit batch", () => {
    expect(parseIdText("Name: Sara Ali\nBatch 24").batch).toBe(2024);
  });

  it("recognises other departments by code or full name", () => {
    expect(parseIdText("NBS").departmentCode).toBe("NBS");
    expect(parseIdText("NUST Business School").departmentCode).toBe("NBS");
    expect(parseIdText("School of Social Sciences & Humanities").departmentCode).toBe(
      "S3H",
    );
  });

  it("returns nulls for garbage instead of guessing", () => {
    expect(parseIdText("@@@ ### 123")).toEqual({
      name: null,
      departmentCode: null,
      batch: null,
    });
    expect(parseIdText("")).toEqual({ name: null, departmentCode: null, batch: null });
  });

  it("does not mistake institution lines for a name", () => {
    expect(
      parseIdText("NATIONAL UNIVERSITY OF SCIENCES AND TECHNOLOGY\nISLAMABAD PAKISTAN")
        .name,
    ).toBeNull();
  });
});

describe("parseIdText on real Tesseract output (synthetic cards)", () => {
  // Captured by running Tesseract 4.0 (best_int) on generated card images, one clean and
  // one rotated, blurred and noisy.
  it("reads a clean card", () => {
    const text = `NATIONAL UNIVERSITY OF SCIENCES & TECHNOLOGY
STUDENT IDENTITY CARD

GUL SALEEM

School of Electrical Engineering and Computer Science

BS Data Science

Batch: 2024
`;
    expect(parseIdText(text)).toEqual({
      name: "Gul Saleem",
      departmentCode: "SEECS",
      batch: 2024,
    });
  });

  it("reads a noisy, rotated card", () => {
    const text = `NATIONAL UNIVERSITY OF SCIENCES & TECHNOLOGY
Name: AHMED KHAN

NUST Business School

MBA Session 2023
`;
    expect(parseIdText(text)).toEqual({
      name: "Ahmed Khan",
      departmentCode: "NBS",
      batch: 2023,
    });
  });
});
