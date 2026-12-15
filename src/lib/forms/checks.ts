/**
 * Quick checks the browser makes before sending a form, so the student gets a clear message next to
 * the field instead of a grey button. The server checks everything again (zod), so these are only
 * for helpful messages, never for security.
 */
export type FieldErrors = Record<string, string>;

const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export function checkEmail(email: string, errors: FieldErrors) {
  if (!email.trim()) errors.email = "Enter your NUST email.";
  else if (!looksLikeEmail(email)) errors.email = "Enter a full email address.";
}

export function checkLogin(v: { email: string; password: string }): FieldErrors {
  const errors: FieldErrors = {};
  checkEmail(v.email, errors);
  if (!v.password) errors.password = "Enter your password.";
  return errors;
}

export function checkCode(code: string, errors: FieldErrors) {
  if (!/^\d{6}$/.test(code)) errors.code = "Enter the 6-digit code from the email.";
}

export function checkVerify(v: { email: string; code: string }): FieldErrors {
  const errors: FieldErrors = {};
  checkEmail(v.email, errors);
  checkCode(v.code, errors);
  return errors;
}

export function checkForgot(v: { email: string }): FieldErrors {
  const errors: FieldErrors = {};
  checkEmail(v.email, errors);
  return errors;
}

export function checkReset(v: {
  email: string;
  code: string;
  password: string;
  confirm: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  checkEmail(v.email, errors);
  checkCode(v.code, errors);
  if (!v.password) errors.password = "Choose a new password.";
  else if (v.password !== v.confirm) errors.confirm = "The two passwords do not match.";
  return errors;
}

/** Reads a text field from a submitted form (this also catches values the browser autofilled). */
export const formText = (form: HTMLFormElement, name: string) =>
  String(new FormData(form).get(name) ?? "");
