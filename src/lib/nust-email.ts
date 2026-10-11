import { ALLOWED_EMAIL_DOMAINS } from "@/config/app";

export type ParsedNustEmail = {
  /** Program letters, e.g. "bsds", "mba", "phd". */
  program: string;
  /** Four-digit batch year, e.g. 2024. */
  batch: number;
  /** Department code from the local part, upper-case, e.g. "SEECS". */
  departmentCode: string | null;
  degreeLevel: "BACHELORS" | "MASTERS" | null;
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Extra allowed domains can be added without a code change via EXTRA_EMAIL_DOMAINS (comma list). */
export function getAllowedEmailDomains(
  extra: string | undefined = process.env.EXTRA_EMAIL_DOMAINS,
): string[] {
  const more = (extra ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return [...ALLOWED_EMAIL_DOMAINS, ...more];
}

/** A domain matches if the email host equals it or is a subdomain of it. */
export function isAllowedEmailDomain(
  email: string,
  domains: readonly string[] = getAllowedEmailDomains(),
): boolean {
  const at = email.lastIndexOf("@");
  if (at < 1) return false;
  const host = email.slice(at + 1).toLowerCase();
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

const MASTERS_PROGRAMS = ["ms", "mphil", "phd", "mba", "emba", "llm", "msc", "mpa"];

/** Degree level implied by a program code such as BSDS (bachelor's) or MSEE / PHD (graduate). */
export function degreeLevelFor(program: string): "BACHELORS" | "MASTERS" {
  const p = program.toLowerCase();
  return MASTERS_PROGRAMS.includes(p) || /^(ms|phd|mphil)/.test(p)
    ? "MASTERS"
    : "BACHELORS";
}

/**
 * Parses addresses like `gsaleem.bsds24seecs@seecs.edu.pk`:
 * `<initial+surname>.<program><yy><department>@<domain>`.
 * Returns null when the pattern is not recognised (other departments may differ), in which
 * case registration simply relies on what the student confirmed.
 */
export function parseNustEmail(email: string): ParsedNustEmail | null {
  const local = normalizeEmail(email).split("@")[0] ?? "";
  const lastSegment = local.split(".").pop() ?? "";
  const m = /^([a-z]{2,8}?)(\d{2})([a-z0-9]{2,12})$/.exec(lastSegment);
  if (!m || !local.includes(".")) return null;
  const [, program, yy, dept] = m;
  return {
    program,
    batch: 2000 + Number(yy),
    departmentCode: dept.toUpperCase(),
    degreeLevel: degreeLevelFor(program),
  };
}

export type DetailsToCheck = {
  departmentCode?: string | null;
  batch?: number | null;
  degreeLevel?: "BACHELORS" | "MASTERS" | null;
};

/**
 * Compares what the NUST email address implies with what the student entered or the ID scan
 * produced, and returns human-readable warnings for the confirmation screen. Warnings never
 * block registration: other departments may format addresses differently.
 */
export function compareEmailWithDetails(
  email: string,
  details: DetailsToCheck,
): string[] {
  const parsed = parseNustEmail(email);
  if (!parsed) return [];
  const warnings: string[] = [];
  if (details.batch && details.batch !== parsed.batch) {
    warnings.push(
      `Your email suggests batch ${parsed.batch}, but you entered ${details.batch}.`,
    );
  }
  if (
    details.departmentCode &&
    parsed.departmentCode &&
    details.departmentCode !== "OTHER" &&
    details.departmentCode.toUpperCase() !== parsed.departmentCode
  ) {
    warnings.push(
      `Your email suggests ${parsed.departmentCode}, but you chose ${details.departmentCode}.`,
    );
  }
  if (
    details.degreeLevel &&
    parsed.degreeLevel &&
    details.degreeLevel !== parsed.degreeLevel
  ) {
    warnings.push(
      `Your email suggests a ${parsed.degreeLevel === "BACHELORS" ? "Bachelor's" : "Master's"} program, but you chose ${details.degreeLevel === "BACHELORS" ? "Bachelor's" : "Master's"}.`,
    );
  }
  return warnings;
}

export type EmailSuggestions = {
  departmentCode?: string;
  batch?: number;
  degreeLevel?: "BACHELORS" | "MASTERS";
};

/**
 * Values the email address implies, limited to departments that exist. Used for the one-click
 * "use the values from my email" fix when an ID scan or manual entry disagrees with the email.
 */
export function suggestionsFromEmail(
  email: string,
  validDepartmentCodes: readonly string[],
): EmailSuggestions | null {
  const parsed = parseNustEmail(email);
  if (!parsed) return null;
  const out: EmailSuggestions = { batch: parsed.batch };
  if (parsed.degreeLevel) out.degreeLevel = parsed.degreeLevel;
  if (parsed.departmentCode && validDepartmentCodes.includes(parsed.departmentCode)) {
    out.departmentCode = parsed.departmentCode;
  }
  return out;
}
