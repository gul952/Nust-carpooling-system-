import { degreeLevelFor } from "@/lib/nust-email";

/**
 * Heuristic extraction of name, department, batch and degree level from OCR text of a NUST ID
 * card. OCR runs in the browser (the image never leaves the device). The result only pre-fills
 * the form: the student always confirms it, so imperfect extraction is safe.
 *
 * Real card layout (seen on a SEECS card): university header, a coloured banner with the
 * department code (e.g. SEECS), the photo, the student's name, a program code with the batch
 * encoded as `2K<yy>` (e.g. BSDS2K24), a 10-digit number, and "Valid upto: <date>".
 */

export type IdExtraction = {
  name: string | null;
  departmentCode: string | null;
  batch: number | null;
  degreeLevel: "BACHELORS" | "MASTERS" | null;
};

const DEPT_KEYWORDS: [string, RegExp][] = [
  ["SEECS", /\bseecs\b|electrical engineering (and|&) computer science/i],
  ["SMME", /\bsmme\b|mechanical (and|&) manufacturing/i],
  ["SCEE", /\bscee\b|civil (and|&) environmental/i],
  ["NICE", /\bnice\b|institute of civil engineering/i],
  ["IESE", /\biese\b|environmental sciences (and|&) engineering/i],
  ["IGIS", /\bigis\b|geographical information/i],
  ["SCME", /\bscme\b|chemical (and|&) materials/i],
  ["SINES", /\bsines\b|interdisciplinary engineering/i],
  ["NBS", /\bnbs\b|business school/i],
  ["S3H", /\bs3h\b|social sciences (and|&) humanities/i],
  ["SADA", /\bsada\b|art,? design (and|&) architecture/i],
  ["SNS", /\bsns\b|natural sciences/i],
  ["ASAB", /\basab\b|applied biosciences/i],
  ["NLS", /\bnls\b|law school/i],
  ["NSHS", /\bnshs\b|health sciences/i],
  ["CEME", /\bceme\b|electrical (and|&) mechanical engineering/i],
  ["MCS", /\bmcs\b|military college of signals/i],
  ["CAE", /\bcae\b|aeronautical engineering/i],
];

const NAME_STOPWORDS = new Set(
  (
    "nust national university of sciences and technology islamabad pakistan student card " +
    "identity id school college institute department engineering computer science electrical " +
    "mechanical civil business social humanities natural applied bioscience biosciences art " +
    "design architecture law health valid issued expiry expires upto date batch session program " +
    "programme degree registration reg no number signature authority principal dean bachelor " +
    "masters phd bs ms be mba"
  ).split(" "),
);

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function extractDepartment(text: string): string | null {
  for (const [code, re] of DEPT_KEYWORDS) if (re.test(text)) return code;
  return null;
}

/**
 * The student code on the card: program letters, "2K", two-digit year (BSDS2K24 = BSDS, 2024).
 * OCR often confuses 2/Z and K/k and inserts spaces, so those are tolerated.
 */
export function extractStudentCode(
  text: string,
): { program: string; batch: number } | null {
  const m = /\b([A-Za-z]{2,8})\s?[2Zz]\s?[Kk]\s?(\d{2})\b/.exec(text);
  if (!m) return null;
  return { program: m[1].toUpperCase(), batch: 2000 + Number(m[2]) };
}

function extractBatch(text: string): number | null {
  const code = extractStudentCode(text);
  if (code) return code.batch;

  const labelled =
    /(batch|session|intake|class\s+of|admission)[^\d]{0,12}((?:20)?\d{2})(?!\d)/i.exec(
      text,
    );
  const candidate = labelled?.[2];
  if (candidate) {
    const y = candidate.length === 2 ? 2000 + Number(candidate) : Number(candidate);
    if (y >= 2000 && y <= 2100) return y;
  }
  // Years elsewhere on the card. Ignore expiry lines ("Valid upto: 31 Sep 2028").
  const withoutExpiry = text
    .split(/\r?\n/)
    .filter((l) => !/valid|expir|upto|up to/i.test(l))
    .join("\n");
  const years = [...withoutExpiry.matchAll(/\b(20[12]\d)\b/g)].map((m) => Number(m[1]));
  const nowYear = new Date().getFullYear();
  const plausible = years.filter((y) => y <= nowYear + 1 && y >= nowYear - 12);
  return plausible.length ? Math.min(...plausible) : null; // earliest year on the card = intake
}

function extractName(text: string): string | null {
  const labelled = /\bname\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{2,60})/i.exec(text);
  const fromLabel = labelled?.[1]?.trim();
  if (fromLabel && fromLabel.split(/\s+/).length >= 2) return titleCase(fromLabel);

  const candidates = text
    .split(/\r?\n/)
    // Names contain no digits; this also drops OCR noise like "Ti 31 Ti 2028".
    .filter((raw) => !/\d/.test(raw))
    .map((raw) =>
      raw
        .replace(/[^A-Za-z .'-]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((l) => {
      const words = l.split(" ");
      if (words.length < 2 || words.length > 4) return false;
      if (words.some((w) => w.length < 2)) return false;
      if (l.replace(/[^A-Za-z]/g, "").length < 6) return false;
      return !words.some((w) => NAME_STOPWORDS.has(w.toLowerCase()));
    });
  if (!candidates.length) return null;
  // The name is the longest plausible line; noise lines are short.
  const best = candidates.reduce((a, b) =>
    b.replace(/[^A-Za-z]/g, "").length > a.replace(/[^A-Za-z]/g, "").length ? b : a,
  );
  return titleCase(best);
}

export function parseIdText(text: string): IdExtraction {
  const code = extractStudentCode(text);
  return {
    name: extractName(text),
    departmentCode: extractDepartment(text),
    batch: extractBatch(text),
    degreeLevel: code ? degreeLevelFor(code.program) : null,
  };
}

/** How many of the four fields were found: used to pick the better of two OCR passes. */
export function extractionScore(e: IdExtraction): number {
  return [e.name, e.departmentCode, e.batch, e.degreeLevel].filter(Boolean).length;
}
