from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

CoachIntent = Literal[
    "WORKOUT_GENERATION",
    "WORKOUT_ADJUSTMENT",
    "EXERCISE_EXPLANATION",
    "NUTRITION_GUIDANCE",
    "PROGRESS_SUMMARY",
    "GENERAL_COACHING",
    "MEDICAL_RED_FLAG",
]


class ExerciseContextItem(BaseModel):
    id: str
    slug: str
    name: str
    category: str
    primaryMuscle: str
    equipment: str
    difficulty: str
    instructions: list[str] = Field(default_factory=list)
    cues: list[str] = Field(default_factory=list)


class FoodContextItem(BaseModel):
    id: str
    name: str
    slug: str
    servingLabel: str
    servingGrams: float
    calories: float
    proteinG: float
    carbsG: float
    fatG: float
    isIndian: bool = False


class UserFitnessContext(BaseModel):
    userId: str
    name: str
    fitnessGoals: list[str] = Field(default_factory=list)
    experienceLevel: str = "BEGINNER"
    workoutFrequencyPerWeek: int = 3
    workoutDurationMinutes: int = 45
    availableEquipment: list[str] = Field(default_factory=lambda: ["BODYWEIGHT"])
    workoutLocation: str = "HOME"
    dietaryPreferences: list[str] = Field(default_factory=lambda: ["NONE"])
    exerciseLimitations: list[str] = Field(default_factory=list)
    limitationNotes: Optional[str] = None
    dailyCalorieTarget: int = 2100
    dailyProteinTargetG: int = 140
    dailyWaterTargetMl: int = 2500
    recentSessionsCount7d: int = 0
    recentMinutes7d: int = 0
    todayCalories: int = 0
    todayProteinG: float = 0.0
    todayWaterMl: int = 0
    latestSleepHours: Optional[float] = None
    latestSorenessScore: Optional[int] = None


class ChatHistoryTurn(BaseModel):
    role: Literal["USER", "ASSISTANT", "SYSTEM"]
    content: str


class CoachRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[ChatHistoryTurn] = Field(default_factory=list)
    context: UserFitnessContext
    exercises: list[ExerciseContextItem] = Field(default_factory=list)


class CoachResponse(BaseModel):
    intent: CoachIntent
    reply: str
    actionItems: list[str] = Field(default_factory=list)
    suggestedExercises: list[ExerciseContextItem] = Field(default_factory=list)
    safetyWarnings: list[str] = Field(default_factory=list)
    providerUsed: str
    usedFallback: bool
    tokensUsed: int = 0
    latencyMs: int = 0


class WorkoutGenerationRequest(BaseModel):
    goalOverride: Optional[str] = None
    daysPerWeek: Optional[int] = Field(default=None, ge=1, le=7)
    focusNotes: Optional[str] = Field(default=None, max_length=400)
    context: UserFitnessContext
    exercises: list[ExerciseContextItem] = Field(min_length=1)


class GeneratedPlannedExercise(BaseModel):
    exerciseId: str
    exerciseName: str
    orderIndex: int
    targetSets: int = Field(ge=1, le=10)
    targetReps: str
    restSeconds: int = Field(ge=15, le=300)
    notes: Optional[str] = None


class GeneratedWorkoutDay(BaseModel):
    dayNumber: int = Field(ge=1, le=7)
    title: str
    focusArea: str
    estimatedMinutes: int = Field(ge=15, le=180)
    isRestDay: bool = False
    plannedExercises: list[GeneratedPlannedExercise] = Field(default_factory=list)


class GeneratedWorkoutPlan(BaseModel):
    title: str
    description: str
    daysPerWeek: int = Field(ge=1, le=7)
    days: list[GeneratedWorkoutDay]
    rationale: str
    safetyNotes: list[str] = Field(default_factory=list)
    providerUsed: str
    usedFallback: bool
    tokensUsed: int = 0
    latencyMs: int = 0


class NutritionInterpretRequest(BaseModel):
    description: str = Field(min_length=2, max_length=600)
    context: UserFitnessContext
    foods: list[FoodContextItem] = Field(default_factory=list)


class InterpretedFoodItem(BaseModel):
    foodId: Optional[str] = None
    name: str
    quantity: float = Field(gt=0, le=20)
    portionLabel: str
    calories: float = Field(ge=0)
    proteinG: float = Field(ge=0)
    carbsG: float = Field(ge=0)
    fatG: float = Field(ge=0)
    isEstimated: bool
    needsConfirmation: bool
    confidence: Literal["HIGH", "MEDIUM", "LOW"]
    source: str


class NutritionInterpretResponse(BaseModel):
    items: list[InterpretedFoodItem]
    totalCalories: float
    totalProteinG: float
    totalCarbsG: float
    totalFatG: float
    clarifyingQuestion: Optional[str] = None
    safetyWarnings: list[str] = Field(default_factory=list)
    providerUsed: str
    usedFallback: bool
    tokensUsed: int = 0
    latencyMs: int = 0


class RecommendationItem(BaseModel):
    category: Literal["TRAINING", "NUTRITION", "RECOVERY", "CONSISTENCY"]
    title: str
    summary: str
    priority: Literal["HIGH", "MEDIUM", "LOW"]


class AdaptiveRecommendationsRequest(BaseModel):
    context: UserFitnessContext


class AdaptiveRecommendationsResponse(BaseModel):
    recommendations: list[RecommendationItem]
    progressSummary: str
    safetyWarnings: list[str] = Field(default_factory=list)
    providerUsed: str
    usedFallback: bool
    tokensUsed: int = 0
    latencyMs: int = 0
