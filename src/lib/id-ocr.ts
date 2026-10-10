/**
 * Heuristic extraction of name, department and batch from OCR text of a NUST ID card.
 * OCR runs in the browser (the image never leaves the device). The result only pre-fills
 * the form: the student always confirms it, so imperfect extraction is safe.
 */

export type IdExtraction = {
  name: string | null;
  departmentCode: string | null;
  batch: number | null;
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
    "design architecture law health valid issued expiry expires date batch session program " +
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

function extractBatch(text: string): number | null {
  const labelled =
    /(batch|session|intake|class\s+of|admission)[^\d]{0,12}((?:20)?\d{2})(?!\d)/i.exec(
      text,
    );
  const candidate = labelled?.[2];
  if (candidate) {
    const y = candidate.length === 2 ? 2000 + Number(candidate) : Number(candidate);
    if (y >= 2000 && y <= 2100) return y;
  }
  const years = [...text.matchAll(/\b(20[12]\d)\b/g)].map((m) => Number(m[1]));
  if (years.length) {
    const nowYear = new Date().getFullYear();
    const plausible = years.filter((y) => y <= nowYear + 1 && y >= nowYear - 12);
    if (plausible.length) return Math.min(...plausible); // earliest year on the card = intake
  }
  return null;
}

function extractName(text: string): string | null {
  const labelled = /\bname\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{2,60})/i.exec(text);
  const fromLabel = labelled?.[1]?.trim();
  if (fromLabel && fromLabel.split(/\s+/).length >= 2) return titleCase(fromLabel);

  const candidates = text
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/[^A-Za-z .'-]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((l) => {
      const words = l.split(" ");
      if (words.length < 2 || words.length > 4) return false;
      if (words.some((w) => w.length < 2)) return false;
      return !words.some((w) => NAME_STOPWORDS.has(w.toLowerCase()));
    });
  return candidates.length ? titleCase(candidates[0]) : null;
}

export function parseIdText(text: string): IdExtraction {
  return {
    name: extractName(text),
    departmentCode: extractDepartment(text),
    batch: extractBatch(text),
  };
}
