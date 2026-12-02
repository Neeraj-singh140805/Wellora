import { Router } from "express";
import { onboardingSchema, type OnboardingInput } from "@wellora/shared";
import { prisma } from "../../lib/prisma.js";
import { serializeFitnessProfile, serializeUser } from "../../lib/serializers.js";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";

export const onboardingRouter = Router();

onboardingRouter.use(authenticate);

/**
 * Derive realistic baseline daily targets from onboarding inputs without inventing fake telemetry.
 * Falls back to balanced defaults when optional biometrics are skipped.
 */
function computeDailyTargets(input: OnboardingInput) {
  const weight = input.weightKg ?? 70;
  const height = input.heightCm ?? 170;
  const age = input.age ?? 28;
  const sexOffset = input.sex === "MALE" ? 5 : input.sex === "FEMALE" ? -161 : -78;

  // Mifflin-St Jeor resting estimate * moderate training activity multiplier
  const bmr = 10 * weight + 6.25 * height - 5 * age + sexOffset;
  const activityFactor =
    input.workoutFrequencyPerWeek >= 5
      ? 1.55
      : input.workoutFrequencyPerWeek >= 3
        ? 1.4
        : 1.25;
  let calories = Math.round(bmr * activityFactor);

  if (input.fitnessGoals.includes("FAT_LOSS")) {
    calories = Math.max(1400, calories - 350);
  } else if (input.fitnessGoals.includes("MUSCLE_GAIN")) {
    calories += 250;
  }

  const proteinFactor = input.fitnessGoals.includes("MUSCLE_GAIN") || input.fitnessGoals.includes("STRENGTH") ? 1.8 : 1.5;
  const proteinG = Math.round(weight * proteinFactor);
  const fatG = Math.round((calories * 0.27) / 9);
  const carbsG = Math.max(80, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
  const waterMl = Math.round(Math.max(2000, Math.min(4500, weight * 35 + input.workoutDurationMinutes * 5)));

  return {
    dailyCalorieTarget: calories,
    dailyProteinTargetG: proteinG,
    dailyCarbsTargetG: carbsG,
    dailyFatTargetG: fatG,
    dailyWaterTargetMl: waterMl,
  };
}

onboardingRouter.get("/", async (req, res, next) => {
  try {
    const profile = await prisma.fitnessProfile.findUnique({
      where: { userId: req.auth!.userId },
    });

    return res.json({
      success: true,
      data: {
        fitnessProfile: profile ? serializeFitnessProfile(profile) : null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

onboardingRouter.put("/", validateBody(onboardingSchema), async (req, res, next) => {
  try {
    const input = req.body as OnboardingInput;
    const targets = computeDailyTargets(input);

    const profileData = {
      fitnessGoals: input.fitnessGoals,
      experienceLevel: input.experienceLevel,
      workoutFrequencyPerWeek: input.workoutFrequencyPerWeek,
      workoutDurationMinutes: input.workoutDurationMinutes,
      availableEquipment: input.availableEquipment,
      workoutLocation: input.workoutLocation,
      dietaryPreferences: input.dietaryPreferences,
      age: input.age ?? null,
      sex: input.sex ?? null,
      heightCm: input.heightCm ?? null,
      weightKg: input.weightKg ?? null,
      targetWeightKg: input.targetWeightKg ?? null,
      exerciseLimitations: input.exerciseLimitations,
      limitationNotes: input.limitationNotes ?? null,
      ...targets,
    };

    const result = await prisma.$transaction(async (tx) => {
      const profile = await tx.fitnessProfile.upsert({
        where: { userId: req.auth!.userId },
        create: {
          userId: req.auth!.userId,
          ...profileData,
        },
        update: profileData,
      });

      const user = await tx.user.update({
        where: { id: req.auth!.userId },
        data: { onboardingCompleted: true },
        include: { fitnessProfile: true },
      });

      // Unlock ONBOARDING_COMPLETE achievement if seeded
      const onboardingAchievement = await tx.achievement.findUnique({
        where: { code: "ONBOARDING_COMPLETE" },
      });
      if (onboardingAchievement) {
        await tx.userAchievement.upsert({
          where: {
            userId_achievementId: {
              userId: req.auth!.userId,
              achievementId: onboardingAchievement.id,
            },
          },
          create: {
            userId: req.auth!.userId,
            achievementId: onboardingAchievement.id,
          },
          update: {},
        });
      }

      return { user, profile };
    });

    return res.json({
      success: true,
      data: {
        user: serializeUser(result.user),
        fitnessProfile: serializeFitnessProfile(result.profile),
      },
    });
  } catch (err) {
    return next(err);
  }
});
