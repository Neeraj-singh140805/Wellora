import { z } from "zod";
import { EXPERIENCE_LEVELS, USER_ROLES } from "../constants.js";

export const adminUpdateUserSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(USER_ROLES).optional(),
});

export const adminCreateExerciseSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9-]+$/),
  category: z.string().trim().min(2).max(60),
  primaryMuscle: z.string().trim().min(2).max(60),
  secondaryMuscles: z.array(z.string().trim()).default([]),
  equipment: z.string().trim().min(2).max(60),
  difficulty: z.enum(EXPERIENCE_LEVELS).default("BEGINNER"),
  instructions: z.array(z.string().trim().min(1)).default([]),
  cues: z.array(z.string().trim().min(1)).default([]),
});

export const adminCreateFoodSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9-]+$/),
  cuisine: z.string().trim().min(2).max(60).default("Indian"),
  category: z.string().trim().min(2).max(60),
  servingLabel: z.string().trim().min(2).max(80),
  servingGrams: z.number().positive().max(2000),
  calories: z.number().min(0).max(5000),
  proteinG: z.number().min(0).max(500),
  carbsG: z.number().min(0).max(500),
  fatG: z.number().min(0).max(500),
  fiberG: z.number().min(0).max(200).nullable().optional(),
  isIndian: z.boolean().default(true),
  source: z.string().trim().min(2).max(60).default("IFCT"),
});

export const adminCreateChallengeSchema = z.object({
  title: z.string().trim().min(3).max(120),
  slug: z.string().trim().min(3).max(120).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().min(5).max(500),
  metricType: z.enum(["WORKOUT_SESSIONS", "WATER_DAYS", "MEAL_LOGS", "POSE_REPS"]),
  targetValue: z.number().int().min(1).max(10000),
  durationDays: z.number().int().min(1).max(90).default(7),
});

export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
export type AdminCreateExerciseInput = z.infer<typeof adminCreateExerciseSchema>;
export type AdminCreateFoodInput = z.infer<typeof adminCreateFoodSchema>;
export type AdminCreateChallengeInput = z.infer<typeof adminCreateChallengeSchema>;
