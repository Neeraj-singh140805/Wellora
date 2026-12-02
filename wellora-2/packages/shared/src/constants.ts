export const BRAND = {
  name: "WELLORA 2.0",
  shortName: "Wellora",
  positioning: "Your Body. Your Potential.",
  tagline: "Train Smarter. Eat Better. Recover Stronger.",
} as const;

export const USER_ROLES = ["USER", "ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const FITNESS_GOALS = [
  "FAT_LOSS",
  "MUSCLE_GAIN",
  "STRENGTH",
  "ENDURANCE",
  "MOBILITY",
  "GENERAL_FITNESS",
] as const;
export type FitnessGoal = (typeof FITNESS_GOALS)[number];

export const FITNESS_GOAL_LABELS: Record<FitnessGoal, string> = {
  FAT_LOSS: "Fat Loss",
  MUSCLE_GAIN: "Muscle Gain",
  STRENGTH: "Strength",
  ENDURANCE: "Endurance",
  MOBILITY: "Mobility & Flexibility",
  GENERAL_FITNESS: "General Fitness",
};

export const EXPERIENCE_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const EXPERIENCE_LEVEL_LABELS: Record<ExperienceLevel, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

export const WORKOUT_LOCATIONS = ["HOME", "GYM", "OUTDOOR", "HYBRID"] as const;
export type WorkoutLocation = (typeof WORKOUT_LOCATIONS)[number];

export const WORKOUT_LOCATION_LABELS: Record<WorkoutLocation, string> = {
  HOME: "Home",
  GYM: "Commercial / Full Gym",
  OUTDOOR: "Outdoor",
  HYBRID: "Hybrid (Home + Gym)",
};

export const EQUIPMENT_OPTIONS = [
  "BODYWEIGHT",
  "DUMBBELLS",
  "BARBELL",
  "KETTLEBELLS",
  "RESISTANCE_BANDS",
  "PULL_UP_BAR",
  "BENCH",
  "CABLE_MACHINE",
  "TREADMILL_CARDIO",
  "YOGA_MAT",
] as const;
export type EquipmentOption = (typeof EQUIPMENT_OPTIONS)[number];

export const EQUIPMENT_LABELS: Record<EquipmentOption, string> = {
  BODYWEIGHT: "Bodyweight Only",
  DUMBBELLS: "Dumbbells",
  BARBELL: "Barbell & Plates",
  KETTLEBELLS: "Kettlebells",
  RESISTANCE_BANDS: "Resistance Bands",
  PULL_UP_BAR: "Pull-Up Bar",
  BENCH: "Adjustable Bench",
  CABLE_MACHINE: "Cable / Rack Machines",
  TREADMILL_CARDIO: "Cardio Machine",
  YOGA_MAT: "Yoga / Mobility Mat",
};

export const DIETARY_PREFERENCES = [
  "NONE",
  "VEGETARIAN",
  "EGGETARIAN",
  "VEGAN",
  "HIGH_PROTEIN",
  "GLUTEN_FREE",
  "DAIRY_FREE",
  "INDIAN_HOME_STYLE",
] as const;
export type DietaryPreference = (typeof DIETARY_PREFERENCES)[number];

export const DIETARY_PREFERENCE_LABELS: Record<DietaryPreference, string> = {
  NONE: "No Restrictions",
  VEGETARIAN: "Vegetarian",
  EGGETARIAN: "Eggetarian",
  VEGAN: "Vegan",
  HIGH_PROTEIN: "High Protein",
  GLUTEN_FREE: "Gluten Free",
  DAIRY_FREE: "Dairy Free",
  INDIAN_HOME_STYLE: "Indian Home-Style",
};

export const BIOLOGICAL_SEX_OPTIONS = ["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"] as const;
export type BiologicalSex = (typeof BIOLOGICAL_SEX_OPTIONS)[number];

export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  DINNER: "Dinner",
  SNACK: "Snack",
};

export const RECOVERY_ENERGY_LEVELS = ["LOW", "MODERATE", "HIGH", "PEAK"] as const;
export type RecoveryEnergyLevel = (typeof RECOVERY_ENERGY_LEVELS)[number];

export const RECOVERY_ENERGY_LABELS: Record<RecoveryEnergyLevel, string> = {
  LOW: "Low",
  MODERATE: "Moderate",
  HIGH: "High",
  PEAK: "Peak",
};

export const EXERCISE_CATEGORIES = [
  "STRENGTH",
  "HYPERTROPHY",
  "CARDIO",
  "MOBILITY",
  "CORE",
] as const;
export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];
