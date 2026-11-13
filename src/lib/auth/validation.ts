import { z } from "zod";
import { DEGREE_LEVELS, GENDERS } from "@/config/app";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";
import { isAllowedEmailDomain, normalizeEmail } from "@/lib/nust-email";

export const emailSchema = z
  .string()
  .trim()
  .max(254)
  .transform(normalizeEmail)
  .pipe(z.email("Enter a valid email address"))
  .refine((e) => isAllowedEmailDomain(e), "Use your NUST university email address");

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(200)
  .refine(
    (p) => /[A-Za-z]/.test(p) && /\d/.test(p),
    "Include at least one letter and one number",
  );

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  departmentCode: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .transform((s) => s.toUpperCase()),
  batch: z.coerce.number().int().min(2000).max(2100),
  gender: z.enum(GENDERS),
  degreeLevel: z.enum(DEGREE_LEVELS),
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const verifySchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export const resendSchema = z.object({ email: emailSchema });

// Login only checks shape: it must not leak policy details about existing accounts.
export const loginSchema = z.object({
  email: z.string().trim().max(254).transform(normalizeEmail),
  password: z.string().min(1).max(200),
});

export const forgotSchema = z.object({ email: emailSchema });

export const resetSchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code"),
  password: passwordSchema,
});
