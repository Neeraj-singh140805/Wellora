import { z } from "zod";
import { RECOVERY_ENERGY_LEVELS } from "../constants.js";

export const upsertRecoveryLogSchema = z.object({
  logDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
  sleepHours: z.number().min(0).max(24).nullable().optional(),
  sleepQuality: z.number().int().min(1).max(5).nullable().optional(),
  energyLevel: z.enum(RECOVERY_ENERGY_LEVELS).nullable().optional(),
  sorenessScore: z.number().int().min(1).max(10).nullable().optional(),
  stressScore: z.number().int().min(1).max(10).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export type UpsertRecoveryLogInput = z.infer<typeof upsertRecoveryLogSchema>;
