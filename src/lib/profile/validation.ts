import { z } from "zod";
import { DEGREE_LEVELS } from "@/config/app";

export const PARTICIPATION_MODES = ["OFFER", "FIND", "EITHER"] as const;

/**
 * Editable profile fields. Gender and email are deliberately NOT editable: gender is a hard
 * matching constraint and the email is the verified identity. Changes go through an admin.
 */
export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  departmentCode: z
    .string()
    .trim()
    .min(2)
    .max(10)
    .transform((s) => s.toUpperCase()),
  batch: z.coerce.number().int().min(2000, "Enter a valid batch year").max(2100),
  degreeLevel: z.enum(DEGREE_LEVELS),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const modeSchema = z.object({ mode: z.enum(PARTICIPATION_MODES) });

/** The map animation choice, saved to the account so it follows the student to every device. */
export const motionSchema = z.object({ motion: z.enum(["on", "off"]) });

export const availabilitySchema = z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) });

/** What matters most: all five factors once, most important first (or empty to go back to the default). */
export const prioritiesSchema = z.object({
  ranking: z
    .array(z.enum(["location", "time", "destination", "vehicle", "fare"]))
    .max(5)
    .refine((r) => r.length === 0 || (r.length === 5 && new Set(r).size === 5), {
      message: "Rank all five, each once.",
    }),
});

export const notificationsSchema = z.object({ notify: z.boolean() });
