import { z } from "zod";

export const examinationTypes = ["BOT", "MID", "END"] as const;

export const createExaminationSchema = z.object({
  termId: z.string().uuid(),
  examinationType: z.enum(examinationTypes),
  durationDays: z.coerce.number().int().min(1).max(30),
  startDate: z.string().date().optional().nullable(),
  sessionLabel: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/)
    .optional(),
});

export const academicYearTransitionSchema = z.object({
  expectedActiveAcademicYearId: z.string().uuid(),
});

export const allocationPreviewSchema = z.object({
  mode: z.enum(["preview", "commit"]),
  seed: z.string().min(1).max(128).optional(),
});
