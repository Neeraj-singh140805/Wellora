import type {
  BiologicalSex,
  DietaryPreference,
  EquipmentOption,
  ExperienceLevel,
  FitnessGoal,
  MealType,
  RecoveryEnergyLevel,
  UserRole,
  WorkoutLocation,
} from "../constants.js";

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface FitnessProfileDTO {
  id: string;
  userId: string;
  fitnessGoals: FitnessGoal[];
  experienceLevel: ExperienceLevel;
  workoutFrequencyPerWeek: number;
  workoutDurationMinutes: number;
  availableEquipment: EquipmentOption[];
  workoutLocation: WorkoutLocation;
  dietaryPreferences: DietaryPreference[];
  age: number | null;
  sex: BiologicalSex | null;
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  exerciseLimitations: string[];
  limitationNotes: string | null;
  dailyCalorieTarget: number;
  dailyProteinTargetG: number;
  dailyCarbsTargetG: number;
  dailyFatTargetG: number;
  dailyWaterTargetMl: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUserDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl: string | null;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
  fitnessProfile: FitnessProfileDTO | null;
}

export interface DashboardSummaryDTO {
  user: {
    id: string;
    name: string;
    onboardingCompleted: boolean;
    experienceLevel: ExperienceLevel | null;
    fitnessGoals: FitnessGoal[];
    workoutFrequencyPerWeek: number | null;
  };
  todaysWorkout: {
    hasActivePlan: boolean;
    planId: string | null;
    planName: string | null;
    dayId: string | null;
    dayTitle: string | null;
    estimatedMinutes: number | null;
    plannedExercisesCount: number;
    status: "SCHEDULED" | "COMPLETED" | "NO_PLAN";
  };
  weeklyActivity: {
    sessionsCompletedThisWeek: number;
    weeklyTargetSessions: number;
    completionRatePercent: number;
    totalMinutesThisWeek: number;
    currentStreakDays: number;
    days: Array<{
      date: string;
      label: string;
      sessionsCount: number;
      minutes: number;
    }>;
  };
  nutritionSummary: {
    caloriesConsumed: number;
    caloriesTarget: number;
    proteinG: number;
    proteinTargetG: number;
    carbsG: number;
    carbsTargetG: number;
    fatG: number;
    fatTargetG: number;
    mealsLoggedToday: number;
  };
  waterIntake: {
    consumedMl: number;
    targetMl: number;
  };
  recentActivity: Array<{
    id: string;
    type: "WORKOUT" | "NUTRITION" | "RECOVERY";
    title: string;
    subtitle: string;
    timestamp: string;
  }>;
  recommendations: Array<{
    id: string;
    title: string;
    summary: string;
    category: string;
    source: "AI_STORED" | "PROFILE_BASELINE";
    createdAt: string;
  }>;
  progressOverview: {
    totalCompletedWorkouts: number;
    totalCaloriesBurned: number;
    latestWeightKg: number | null;
    targetWeightKg: number | null;
    unreadNotifications: number;
  };
}

// ============================================================================
// Phase 2 DTOs — Smart Workout Studio
// ============================================================================

export interface ExerciseDTO {
  id: string;
  slug: string;
  name: string;
  category: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  difficulty: ExperienceLevel;
  instructions: string[];
  cues: string[];
  videoUrl: string | null;
  thumbnailUrl: string | null;
}

export interface PlannedExerciseDTO {
  id: string;
  workoutDayId: string;
  exerciseId: string;
  orderIndex: number;
  targetSets: number;
  targetReps: string;
  targetWeight: number | null;
  restSeconds: number;
  notes: string | null;
  exercise: ExerciseDTO;
}

export interface WorkoutDayDTO {
  id: string;
  workoutPlanId: string;
  dayNumber: number;
  title: string;
  focusArea: string | null;
  estimatedMinutes: number;
  isRestDay: boolean;
  plannedExercises: PlannedExerciseDTO[];
}

export interface WorkoutPlanDTO {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  source: "MANUAL" | "AI_GENERATED";
  isActive: boolean;
  daysPerWeek: number;
  createdAt: string;
  updatedAt: string;
  days: WorkoutDayDTO[];
}

export interface SetLogDTO {
  id: string;
  workoutSessionId: string;
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  repsCompleted: number;
  weightKg: number | null;
  rpe: number | null;
  isPersonalRecord: boolean;
  completedAt: string;
}

export interface WorkoutSessionDTO {
  id: string;
  userId: string;
  workoutPlanId: string | null;
  workoutDayId: string | null;
  title: string;
  status: "IN_PROGRESS" | "COMPLETED" | "ABANDONED";
  startedAt: string;
  completedAt: string | null;
  durationMinutes: number | null;
  caloriesBurned: number | null;
  notes: string | null;
  setLogs: SetLogDTO[];
}

export interface PersonalRecordDTO {
  exerciseId: string;
  exerciseName: string;
  primaryMuscle: string;
  maxWeightKg: number | null;
  bestReps: number;
  estimatedOneRepMaxKg: number | null;
  achievedAt: string;
}

// ============================================================================
// Phase 2 DTOs — Nutrition, Water & Recovery
// ============================================================================

export interface FoodDTO {
  id: string;
  name: string;
  slug: string;
  cuisine: string;
  category: string;
  servingLabel: string;
  servingGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  isIndian: boolean;
  isVerified: boolean;
  source: string;
}

export interface NutritionLogItemDTO {
  id: string;
  foodId: string | null;
  quantity: number;
  portionLabel: string;
  isEstimated: boolean;
  confirmedByUser: boolean;
  foodNameSnapshot: string;
  caloriesSnapshot: number;
  proteinSnapshotG: number;
  carbsSnapshotG: number;
  fatSnapshotG: number;
}

export interface NutritionLogDTO {
  id: string;
  logDate: string;
  mealType: MealType;
  notes: string | null;
  createdAt: string;
  items: NutritionLogItemDTO[];
}

export interface MealSuggestionDTO {
  title: string;
  mealType: MealType;
  reason: string;
  foods: Array<{
    foodId: string;
    name: string;
    servingLabel: string;
    calories: number;
    proteinG: number;
  }>;
  totalCalories: number;
  totalProteinG: number;
}

export interface NutritionDailyOverviewDTO {
  date: string;
  totals: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  targets: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    waterMl: number;
  };
  waterConsumedMl: number;
  logs: NutritionLogDTO[];
  waterLogs: WaterLogDTO[];
  suggestions: MealSuggestionDTO[];
}

export interface WaterLogDTO {
  id: string;
  amountMl: number;
  loggedAt: string;
}

export interface RecoveryLogDTO {
  id: string;
  logDate: string;
  sleepHours: number | null;
  sleepQuality: number | null;
  energyLevel: RecoveryEnergyLevel | null;
  sorenessScore: number | null;
  stressScore: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryOverviewDTO {
  logs: RecoveryLogDTO[];
  restDaySuggestion: {
    shouldRest: boolean;
    readinessLabel: "READY_TO_TRAIN" | "LIGHT_ACTIVITY" | "REST_RECOMMENDED";
    reason: string;
    disclaimer: string;
    metricsUsed: {
      consecutiveTrainingDays: number;
      latestSleepHours: number | null;
      latestSorenessScore: number | null;
      todayWaterMl: number;
    };
  };
}

// ============================================================================
// Phase 3 DTOs — AI Coach, Workout Generator, Nutrition Interpreter
// ============================================================================

export type CoachIntent =
  | "WORKOUT_GENERATION"
  | "WORKOUT_ADJUSTMENT"
  | "EXERCISE_EXPLANATION"
  | "NUTRITION_GUIDANCE"
  | "PROGRESS_SUMMARY"
  | "GENERAL_COACHING"
  | "MEDICAL_RED_FLAG";

export interface ChatMessageDTO {
  id: string;
  role: "USER" | "ASSISTANT" | "SYSTEM";
  content: string;
  intent: string | null;
  structuredPayload: {
    actionItems?: string[];
    suggestedExercises?: ExerciseDTO[];
    safetyWarnings?: string[];
    providerUsed?: string;
    usedFallback?: boolean;
  } | null;
  tokensUsed: number | null;
  latencyMs: number | null;
  createdAt: string;
}

export interface ChatSessionDTO {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages?: ChatMessageDTO[];
}

export interface CoachReplyResultDTO {
  sessionId: string;
  userMessage: ChatMessageDTO;
  assistantMessage: ChatMessageDTO;
  intent: CoachIntent;
  actionItems: string[];
  suggestedExercises: ExerciseDTO[];
  safetyWarnings: string[];
  providerUsed: string;
  usedFallback: boolean;
}

export interface InterpretedFoodItemDTO {
  foodId: string | null;
  name: string;
  quantity: number;
  portionLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  isEstimated: boolean;
  needsConfirmation: boolean;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  source: string;
}

export interface NutritionInterpretResultDTO {
  items: InterpretedFoodItemDTO[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  clarifyingQuestion: string | null;
  safetyWarnings: string[];
  providerUsed: string;
  usedFallback: boolean;
}

export interface AdaptiveRecommendationsRefreshDTO {
  progressSummary: string;
  providerUsed: string;
  usedFallback: boolean;
  recommendations: Array<{
    id: string;
    category: string;
    title: string;
    summary: string;
    createdAt: string;
  }>;
}

// ============================================================================
// Phase 4 DTOs — Computer Vision Form Analysis
// ============================================================================

export interface PoseSessionDTO {
  id: string;
  exerciseType: "SQUAT" | "PUSHUP" | "LUNGE";
  repsCount: number;
  goodFormReps: number;
  durationSeconds: number;
  feedbackSummary: string[];
  landmarkSummary: {
    minPrimaryAngleDeg?: number | null;
    avgPrimaryAngleDeg?: number | null;
    dominantSide?: "LEFT" | "RIGHT";
    videoStored?: boolean;
  } | null;
  createdAt: string;
}

// ============================================================================
// Phase 5 DTOs — Analytics, Gamification, Notifications & Admin
// ============================================================================

export interface AnalyticsOverviewDTO {
  rangeDays: number;
  consistency: {
    completedSessionsInRange: number;
    targetSessionsInRange: number;
    consistencyPercent: number;
    currentStreakDays: number;
    longestStreakDays: number;
    totalVolumeKg: number;
    totalTrainingMinutes: number;
  };
  weeklyFrequency: Array<{
    weekLabel: string;
    sessions: number;
    minutes: number;
    volumeKg: number;
  }>;
  strengthProgression: Array<{
    exerciseId: string;
    exerciseName: string;
    points: Array<{
      date: string;
      maxWeightKg: number;
      estimatedOneRepMaxKg: number;
      volumeKg: number;
    }>;
  }>;
  nutritionHistory: Array<{
    date: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  }>;
  goalProgress: {
    weeklySessionsTarget: number;
    weeklySessionsActual: number;
    dailyCalorieTarget: number;
    avgDailyCalories: number;
    currentWeightKg: number | null;
    targetWeightKg: number | null;
  };
  personalRecords: PersonalRecordDTO[];
  weeklyReport: {
    summary: string;
    highlights: string[];
    generatedAt: string;
  };
}

export interface ChallengeDTO {
  id: string;
  slug: string;
  title: string;
  description: string;
  metricType: string;
  targetValue: number;
  startDate: string;
  endDate: string;
  status: "ACTIVE" | "UPCOMING" | "COMPLETED";
  participantsCount: number;
  joined: boolean;
  userProgress: number;
  completedAt: string | null;
}

export interface AchievementDTO {
  id: string;
  code: string;
  title: string;
  description: string;
  badgeIcon: string;
  threshold: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface GamificationOverviewDTO {
  currentStreakDays: number;
  totalCompletedWorkouts: number;
  totalPersonalRecords: number;
  challenges: ChallengeDTO[];
  achievements: AchievementDTO[];
  leaderboard: Array<{
    rank: number;
    displayName: string;
    completedSessions: number;
    achievementsCount: number;
    isCurrentUser: boolean;
  }>;
}

export interface NotificationDTO {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface AdminOverviewDTO {
  totals: {
    users: number;
    activeUsers: number;
    exercises: number;
    foods: number;
    challenges: number;
    completedWorkouts: number;
  };
  aiUsage: {
    totalMessages: number;
    totalTokensUsed: number;
    avgLatencyMs: number;
    totalRecommendations: number;
  };
  recentErrors: Array<{
    id: string;
    timestamp: string;
    method: string;
    path: string;
    statusCode: number;
    code: string;
    message: string;
  }>;
  auditLogs: Array<{
    id: string;
    actorEmail: string;
    action: string;
    entityType: string;
    entityId: string | null;
    createdAt: string;
  }>;
}
