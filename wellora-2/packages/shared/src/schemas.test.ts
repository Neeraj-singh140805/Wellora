import { describe, expect, it } from "vitest";
import {
  createNutritionLogSchema,
  createWaterLogSchema,
  createWorkoutPlanSchema,
  loginSchema,
  onboardingSchema,
  registerSchema,
  upsertRecoveryLogSchema,
} from "./index.js";

describe("@wellora/shared schemas", () => {
  it("validates strong registration payloads", () => {
    const valid = registerSchema.safeParse({
      name: "Aarav Sharma",
      email: "Aarav@Example.com",
      password: "StrongPassword1",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe("aarav@example.com");
    }
  });

  it("rejects weak passwords", () => {
    const invalid = registerSchema.safeParse({
      name: "Aarav",
      email: "aarav@example.com",
      password: "weak",
    });
    expect(invalid.success).toBe(false);
  });

  it("validates login payloads", () => {
    const valid = loginSchema.safeParse({
      email: "user@wellora.fit",
      password: "Password1",
    });
    expect(valid.success).toBe(true);
  });

  it("allows skipping optional fields during onboarding", () => {
    const parsed = onboardingSchema.safeParse({
      fitnessGoals: ["STRENGTH", "FAT_LOSS"],
      experienceLevel: "INTERMEDIATE",
      workoutFrequencyPerWeek: 4,
      workoutDurationMinutes: 45,
      availableEquipment: ["DUMBBELLS", "BODYWEIGHT"],
      workoutLocation: "HOME",
      dietaryPreferences: ["INDIAN_HOME_STYLE", "HIGH_PROTEIN"],
      age: "",
      heightCm: null,
      weightKg: undefined,
      targetWeightKg: "",
      exerciseLimitations: [],
      limitationNotes: null,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.age).toBeNull();
      expect(parsed.data.weightKg).toBeNull();
    }
  });

  it("rejects onboarding without fitness goals", () => {
    const parsed = onboardingSchema.safeParse({
      fitnessGoals: [],
      experienceLevel: "BEGINNER",
      workoutFrequencyPerWeek: 3,
      workoutDurationMinutes: 30,
      availableEquipment: ["BODYWEIGHT"],
      workoutLocation: "HOME",
      dietaryPreferences: ["NONE"],
    });
    expect(parsed.success).toBe(false);
  });

  it("validates workout plan payload", () => {
    const parsed = createWorkoutPlanSchema.safeParse({
      title: "Upper / Lower Split",
      daysPerWeek: 4,
      days: [
        {
          dayNumber: 1,
          title: "Upper Strength",
          estimatedMinutes: 45,
          isRestDay: false,
          plannedExercises: [
            {
              exerciseId: "11111111-1111-4111-8111-111111111111",
              orderIndex: 0,
              targetSets: 3,
              targetReps: "8-10",
              restSeconds: 90,
            },
          ],
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it("requires confirmation when nutrition item is marked estimated", () => {
    const unconfirmed = createNutritionLogSchema.safeParse({
      logDate: "2026-12-02",
      mealType: "LUNCH",
      items: [
        {
          customFoodName: "Homemade Dal Tadka",
          quantity: 1,
          portionLabel: "1 bowl",
          isEstimated: true,
          confirmedByUser: false,
          calories: 210,
        },
      ],
    });
    expect(unconfirmed.success).toBe(false);

    const confirmed = createNutritionLogSchema.safeParse({
      logDate: "2026-12-02",
      mealType: "LUNCH",
      items: [
        {
          customFoodName: "Homemade Dal Tadka",
          quantity: 1,
          portionLabel: "1 bowl",
          isEstimated: true,
          confirmedByUser: true,
          calories: 210,
          proteinG: 11,
          carbsG: 26,
          fatG: 7,
        },
      ],
    });
    expect(confirmed.success).toBe(true);
  });

  it("validates water and recovery payloads", () => {
    expect(createWaterLogSchema.safeParse({ amountMl: 500 }).success).toBe(true);
    expect(
      upsertRecoveryLogSchema.safeParse({
        logDate: "2026-12-02",
        sleepHours: 7.5,
        sleepQuality: 4,
        energyLevel: "HIGH",
        sorenessScore: 3,
      }).success
    ).toBe(true);
  });
});
