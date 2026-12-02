import { z } from "zod";

export const plannedExerciseInputSchema = z.object({
  exerciseId: z.string().uuid("Invalid exercise ID"),
  orderIndex: z.number().int().min(0).max(50),
  targetSets: z.number().int().min(1).max(20).default(3),
  targetReps: z.string().trim().min(1).max(30).default("8-12"),
  targetWeight: z.number().min(0).max(1000).nullable().optional(),
  restSeconds: z.number().int().min(10).max(600).default(60),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const workoutDayInputSchema = z.object({
  dayNumber: z.number().int().min(1).max(7),
  title: z.string().trim().min(2, "Day title is required").max(80),
  focusArea: z.string().trim().max(80).nullable().optional(),
  estimatedMinutes: z.number().int().min(10).max(240).default(45),
  isRestDay: z.boolean().default(false),
  plannedExercises: z.array(plannedExerciseInputSchema).max(20).default([]),
});

export const createWorkoutPlanSchema = z.object({
  title: z.string().trim().min(2, "Plan title must be at least 2 characters").max(100),
  description: z.string().trim().max(500).nullable().optional(),
  daysPerWeek: z.number().int().min(1).max(7).default(3),
  isActive: z.boolean().default(true),
  days: z
    .array(workoutDayInputSchema)
    .min(1, "Add at least one workout day")
    .max(7, "Maximum 7 days in a weekly split"),
});

export const updateWorkoutPlanSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  daysPerWeek: z.number().int().min(1).max(7).optional(),
  isActive: z.boolean().optional(),
  days: z.array(workoutDayInputSchema).min(1).max(7).optional(),
});

export const substituteExerciseSchema = z.object({
  newExerciseId: z.string().uuid("Invalid replacement exercise ID"),
  targetSets: z.number().int().min(1).max(20).optional(),
  targetReps: z.string().trim().min(1).max(30).optional(),
  restSeconds: z.number().int().min(10).max(600).optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const startSessionSchema = z.object({
  title: z.string().trim().min(2, "Session title is required").max(120),
  workoutPlanId: z.string().uuid().nullable().optional(),
  workoutDayId: z.string().uuid().nullable().optional(),
});

export const logSetSchema = z.object({
  exerciseId: z.string().uuid("Invalid exercise ID"),
  setNumber: z.number().int().min(1).max(30),
  repsCompleted: z.number().int().min(1).max(500),
  weightKg: z.number().min(0).max(1000).nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
});

export const completeSessionSchema = z.object({
  status: z.enum(["COMPLETED", "ABANDONED"]).default("COMPLETED"),
  durationMinutes: z.number().int().min(1).max(360).nullable().optional(),
  caloriesBurned: z.number().int().min(0).max(5000).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type CreateWorkoutPlanInput = z.infer<typeof createWorkoutPlanSchema>;
export type UpdateWorkoutPlanInput = z.infer<typeof updateWorkoutPlanSchema>;
export type SubstituteExerciseInput = z.infer<typeof substituteExerciseSchema>;
export type StartSessionInput = z.infer<typeof startSessionSchema>;
export type LogSetInput = z.infer<typeof logSetSchema>;
export type CompleteSessionInput = z.infer<typeof completeSessionSchema>;
