import { z } from "zod";

export const SENIOR_CLASSES: Record<string, string[]> = {
  "SENIOR 1": ["1A", "1B", "1C", "1D"],
  "SENIOR 2": ["2A", "2B"],
  "SENIOR 3": ["3A", "3B"],
  "SENIOR 4": ["ARH", "MS1", "MS2"],
  "SENIOR 5": ["ARH", "MS1", "MS2"],
  "SENIOR 6": ["PCB", "PCM", "MPC", "MPG", "MCB", "MEG", "HGL", "HLP"],
};

export const studentCreateSchema = z.object({
  studentId: z.string().trim().max(50).nullable().optional(),
  firstName: z.string().trim().min(1, "First name is required").max(100),
  lastName: z.string().trim().min(1, "Last name is required").max(100),
  seniorLevel: z.enum([
    "SENIOR 1",
    "SENIOR 2",
    "SENIOR 3",
    "SENIOR 4",
    "SENIOR 5",
    "SENIOR 6",
  ]),
  classId: z.string().uuid("Select a valid class"),
});

export const studentUpdateSchema = z.object({
  studentId: z.string().trim().max(50).nullable().optional(),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
});

export const transferSchema = z.object({
  destinationClassId: z.string().uuid("Select a valid destination class"),
  reason: z.string().trim().max(500).optional(),
});

export const withdrawSchema = z.object({
  reason: z.string().trim().min(1, "A removal reason is required").max(500),
});
