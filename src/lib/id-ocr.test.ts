import { describe, expect, it } from "vitest";
import { extractionScore, extractStudentCode, parseIdText } from "./id-ocr";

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
      degreeLevel: null,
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
      degreeLevel: null,
    });
    expect(parseIdText("")).toEqual({
      name: null,
      departmentCode: null,
      batch: null,
      degreeLevel: null,
    });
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
      degreeLevel: null,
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
      degreeLevel: null,
    });
  });
});

// Layout and OCR noise captured from a real SEECS card (photographed with a phone, preprocessed with
// preprocessForOcr, read by Tesseract 4.0). Name and numbers are replaced with fake values.
describe("parseIdText on a real NUST card layout", () => {
  const REAL = `© NATIONAL UNIVERSITY OF
SCIENCES & TECHNOLOGY
ISLAMABAD
SEECS :
“Aw,
Aisha Khan Raza
BSDS2K24
00000123456
UIE DAR
`;

  it("reads department, name, batch and degree level", () => {
    expect(parseIdText(REAL)).toEqual({
      name: "Aisha Khan Raza",
      departmentCode: "SEECS",
      batch: 2024,
      degreeLevel: "BACHELORS",
    });
  });

  it("does not mistake the expiry year for a batch year", () => {
    const withExpiry = `SEECS\nAisha Khan Raza\nValid upto: 31 Sep 2028`;
    expect(parseIdText(withExpiry).batch).toBeNull();
  });

  it("ignores noise lines such as 'Ti 31 Ti 2028' when choosing the name", () => {
    const noisy = `APY sciences & TecrvoL0G:\n> SLAMABAD\nSEECS :\nAisha Khan Raza\nBSDS2K24\n00000123456\nTi 31 Ti 2028\nRUE`;
    expect(parseIdText(noisy)).toMatchObject({
      name: "Aisha Khan Raza",
      departmentCode: "SEECS",
      batch: 2024,
    });
  });

  it("tolerates OCR confusions in the student code (Z for 2, spaces, lower-case k)", () => {
    expect(extractStudentCode("BSDS2K24")).toEqual({ program: "BSDS", batch: 2024 });
    expect(extractStudentCode("BSDS ZK 24")).toEqual({ program: "BSDS", batch: 2024 });
    expect(extractStudentCode("bsds2k24")).toEqual({ program: "BSDS", batch: 2024 });
    expect(extractStudentCode("MSEE2K23")).toEqual({ program: "MSEE", batch: 2023 });
    expect(extractStudentCode("hello world")).toBeNull();
  });

  it("derives master's from graduate program codes", () => {
    expect(parseIdText("MSEE2K23").degreeLevel).toBe("MASTERS");
    expect(parseIdText("PHD2K22").degreeLevel).toBe("MASTERS");
    expect(parseIdText("BBA2K23").degreeLevel).toBe("BACHELORS");
  });

  it("scores how complete an extraction is", () => {
    expect(extractionScore(parseIdText(REAL))).toBe(4);
    expect(extractionScore(parseIdText("junk"))).toBe(0);
  });
});
