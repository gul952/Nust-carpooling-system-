import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

/** Opaque session token sent to the browser. Only its hash is stored. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** 6-digit numeric code, uniformly random. */
export function generateVerificationCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/**
 * Codes are hashed with HMAC(AUTH_SECRET, email:code). With only 10^6 possibilities a plain
 * hash would be brute-forceable from a leaked database, so the secret matters; attempts are
 * also limited per code.
 */
export function hashVerificationCode(
  email: string,
  code: string,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`${email.toLowerCase()}:${code}`)
    .digest("hex");
}

export function verifyVerificationCode(
  email: string,
  code: string,
  expectedHash: string,
  secret: string,
): boolean {
  const actual = Buffer.from(hashVerificationCode(email, code, secret), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
