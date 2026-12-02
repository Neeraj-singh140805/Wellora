import type { FitnessProfile, User } from "@prisma/client";
import type {
  AuthUserDTO,
  BiologicalSex,
  DietaryPreference,
  EquipmentOption,
  ExperienceLevel,
  FitnessGoal,
  FitnessProfileDTO,
  UserRole,
  WorkoutLocation,
} from "@wellora/shared";

export function serializeFitnessProfile(profile: FitnessProfile): FitnessProfileDTO {
  return {
    id: profile.id,
    userId: profile.userId,
    fitnessGoals: profile.fitnessGoals as FitnessGoal[],
    experienceLevel: profile.experienceLevel as ExperienceLevel,
    workoutFrequencyPerWeek: profile.workoutFrequencyPerWeek,
    workoutDurationMinutes: profile.workoutDurationMinutes,
    availableEquipment: profile.availableEquipment as EquipmentOption[],
    workoutLocation: profile.workoutLocation as WorkoutLocation,
    dietaryPreferences: profile.dietaryPreferences as DietaryPreference[],
    age: profile.age,
    sex: profile.sex as BiologicalSex | null,
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    targetWeightKg: profile.targetWeightKg,
    exerciseLimitations: profile.exerciseLimitations,
    limitationNotes: profile.limitationNotes,
    dailyCalorieTarget: profile.dailyCalorieTarget,
    dailyProteinTargetG: profile.dailyProteinTargetG,
    dailyCarbsTargetG: profile.dailyCarbsTargetG,
    dailyFatTargetG: profile.dailyFatTargetG,
    dailyWaterTargetMl: profile.dailyWaterTargetMl,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export function serializeUser(
  user: User & { fitnessProfile?: FitnessProfile | null }
): AuthUserDTO {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as UserRole,
    avatarUrl: user.avatarUrl,
    onboardingCompleted: user.onboardingCompleted,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    fitnessProfile: user.fitnessProfile
      ? serializeFitnessProfile(user.fitnessProfile)
      : null,
  };
}
