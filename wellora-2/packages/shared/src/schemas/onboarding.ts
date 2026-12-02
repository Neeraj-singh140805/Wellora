import { z } from "zod";
import {
  BIOLOGICAL_SEX_OPTIONS,
  DIETARY_PREFERENCES,
  EQUIPMENT_OPTIONS,
  EXPERIENCE_LEVELS,
  FITNESS_GOALS,
  WORKOUT_LOCATIONS,
} from "../constants.js";

const optionalPositiveNumber = (min: number, max: number, label: string) =>
  z.preprocess(
    (val) => (val === "" || val === undefined ? null : val),
    z
      .number({ invalid_type_error: `${label} must be a number` })
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`)
      .nullable()
      .optional()
  );

export const onboardingSchema = z.object({
  fitnessGoals: z
    .array(z.enum(FITNESS_GOALS))
    .min(1, "Select at least one fitness goal")
    .max(4, "Select up to 4 primary goals"),
  experienceLevel: z.enum(EXPERIENCE_LEVELS, {
    required_error: "Select your experience level",
  }),
  workoutFrequencyPerWeek: z
    .number({ invalid_type_error: "Workout frequency must be a number" })
    .int()
    .min(1, "Train at least 1 day per week")
    .max(7, "Maximum 7 days per week"),
  workoutDurationMinutes: z
    .number({ invalid_type_error: "Workout duration must be a number" })
    .int()
    .min(15, "Minimum session length is 15 minutes")
    .max(180, "Maximum session length is 180 minutes"),
  availableEquipment: z
    .array(z.enum(EQUIPMENT_OPTIONS))
    .min(1, "Select at least one equipment option (or Bodyweight Only)"),
  workoutLocation: z.enum(WORKOUT_LOCATIONS, {
    required_error: "Select a preferred workout location",
  }),
  dietaryPreferences: z.array(z.enum(DIETARY_PREFERENCES)).default(["NONE"]),

  // Optional measurements & limitations (user may skip)
  age: optionalPositiveNumber(13, 120, "Age"),
  sex: z.enum(BIOLOGICAL_SEX_OPTIONS).nullable().optional(),
  heightCm: optionalPositiveNumber(80, 260, "Height (cm)"),
  weightKg: optionalPositiveNumber(25, 350, "Weight (kg)"),
  targetWeightKg: optionalPositiveNumber(25, 350, "Target weight (kg)"),
  exerciseLimitations: z.array(z.string().trim().min(1).max(80)).max(15).default([]),
  limitationNotes: z
    .string()
    .trim()
    .max(500, "Notes cannot exceed 500 characters")
    .nullable()
    .optional(),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;
