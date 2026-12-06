import type {
  AINutritionInterpretInput,
  AIWorkoutGenerationInput,
  AdaptiveRecommendationsRefreshDTO,
  AdminCreateChallengeInput,
  AdminCreateExerciseInput,
  AdminCreateFoodInput,
  AdminOverviewDTO,
  AdminUpdateUserInput,
  AnalyticsOverviewDTO,
  ApiResponse,
  AuthUserDTO,
  ChatSessionDTO,
  CoachChatInput,
  CoachReplyResultDTO,
  CompleteSessionInput,
  CreateNutritionLogInput,
  CreatePoseSessionInput,
  CreateWaterLogInput,
  CreateWorkoutPlanInput,
  DashboardSummaryDTO,
  ExerciseDTO,
  FitnessProfileDTO,
  FoodDTO,
  GamificationOverviewDTO,
  LogSetInput,
  LoginInput,
  NotificationDTO,
  NutritionDailyOverviewDTO,
  NutritionInterpretResultDTO,
  OnboardingInput,
  PersonalRecordDTO,
  PlannedExerciseDTO,
  PoseSessionDTO,
  RecoveryLogDTO,
  RecoveryOverviewDTO,
  RegisterInput,
  SetLogDTO,
  StartSessionInput,
  SubstituteExerciseInput,
  UpdateUserInput,
  UpdateWorkoutPlanInput,
  UpsertRecoveryLogInput,
  WaterLogDTO,
  WorkoutPlanDTO,
  WorkoutSessionDTO,
} from "@wellora/shared";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5002"
).replace(/\/+$/, "");

const IS_LOCAL_API =
  API_BASE_URL.includes("localhost") || API_BASE_URL.includes("127.0.0.1");

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, string[] | undefined>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string[] | undefined>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const timeoutMs = path.startsWith("/api/v1/ai")
    ? IS_LOCAL_API
      ? 30_000
      : 75_000
    : IS_LOCAL_API
      ? 12_000
      : 55_000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: init.signal ?? controller.signal,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      const hint = IS_LOCAL_API
        ? `Ensure the Wellora API server is running at ${API_BASE_URL}.`
        : `The API service at ${API_BASE_URL} may be suspended, crashing on startup, or set to the wrong URL.`;
      throw new ApiClientError(
        504,
        "REQUEST_TIMEOUT",
        `Server took too long to respond (${Math.round(timeoutMs / 1000)}s). ${hint}`
      );
    }
    throw new ApiClientError(
      503,
      "NETWORK_ERROR",
      `Cannot reach Wellora API at ${API_BASE_URL}. Make sure the backend server is running.`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;

  if (!response.ok || !payload || !payload.success) {
    const errObj = payload && !payload.success ? payload.error : undefined;
    throw new ApiClientError(
      response.status,
      errObj?.code ?? "REQUEST_FAILED",
      errObj?.message ?? `Request failed (${response.status})`,
      errObj?.details as Record<string, string[] | undefined> | undefined
    );
  }

  return payload.data;
}

export const welloraApi = {
  auth: {
    register: (body: RegisterInput) =>
      apiRequest<{ user: AuthUserDTO }>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    login: (body: LoginInput) =>
      apiRequest<{ user: AuthUserDTO }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    logout: () =>
      apiRequest<{ message: string }>("/api/v1/auth/logout", {
        method: "POST",
      }),
    me: () => apiRequest<{ user: AuthUserDTO }>("/api/v1/auth/me"),
  },
  users: {
    updateMe: (body: UpdateUserInput) =>
      apiRequest<{ user: AuthUserDTO }>("/api/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
  },
  onboarding: {
    get: () =>
      apiRequest<{ fitnessProfile: FitnessProfileDTO | null }>(
        "/api/v1/onboarding"
      ),
    save: (body: OnboardingInput) =>
      apiRequest<{ user: AuthUserDTO; fitnessProfile: FitnessProfileDTO }>(
        "/api/v1/onboarding",
        {
          method: "PUT",
          body: JSON.stringify(body),
        }
      ),
  },
  dashboard: {
    summary: () => apiRequest<DashboardSummaryDTO>("/api/v1/dashboard/summary"),
  },
  exercises: {
    list: (params: {
      search?: string;
      category?: string;
      equipment?: string;
      difficulty?: string;
      limit?: number;
    } = {}) => {
      const qs = new URLSearchParams();
      if (params.search) qs.set("search", params.search);
      if (params.category) qs.set("category", params.category);
      if (params.equipment) qs.set("equipment", params.equipment);
      if (params.difficulty) qs.set("difficulty", params.difficulty);
      if (params.limit) qs.set("limit", String(params.limit));
      const query = qs.toString();
      return apiRequest<{ exercises: ExerciseDTO[] }>(
        `/api/v1/exercises${query ? `?${query}` : ""}`
      );
    },
    detail: (id: string) =>
      apiRequest<{ exercise: ExerciseDTO; substitutions: ExerciseDTO[] }>(
        `/api/v1/exercises/${id}`
      ),
  },
  workouts: {
    listPlans: () =>
      apiRequest<{ plans: WorkoutPlanDTO[] }>("/api/v1/workouts/plans"),
    createPlan: (body: CreateWorkoutPlanInput) =>
      apiRequest<{ plan: WorkoutPlanDTO }>("/api/v1/workouts/plans", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    createStarterPlan: () =>
      apiRequest<{ plan: WorkoutPlanDTO }>("/api/v1/workouts/plans/starter", {
        method: "POST",
      }),
    updatePlan: (planId: string, body: UpdateWorkoutPlanInput) =>
      apiRequest<{ plan: WorkoutPlanDTO }>(`/api/v1/workouts/plans/${planId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    deletePlan: (planId: string) =>
      apiRequest<{ deletedId: string }>(`/api/v1/workouts/plans/${planId}`, {
        method: "DELETE",
      }),
    substitutePlannedExercise: (
      plannedExerciseId: string,
      body: SubstituteExerciseInput
    ) =>
      apiRequest<{ plannedExercise: PlannedExerciseDTO }>(
        `/api/v1/workouts/planned-exercises/${plannedExerciseId}/substitute`,
        {
          method: "PATCH",
          body: JSON.stringify(body),
        }
      ),
    listSessions: () =>
      apiRequest<{ sessions: WorkoutSessionDTO[] }>("/api/v1/workouts/sessions"),
    startSession: (body: StartSessionInput) =>
      apiRequest<{ session: WorkoutSessionDTO }>("/api/v1/workouts/sessions", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    logSet: (sessionId: string, body: LogSetInput) =>
      apiRequest<{ setLog: SetLogDTO }>(
        `/api/v1/workouts/sessions/${sessionId}/sets`,
        {
          method: "POST",
          body: JSON.stringify(body),
        }
      ),
    deleteSet: (sessionId: string, setId: string) =>
      apiRequest<{ deletedId: string }>(
        `/api/v1/workouts/sessions/${sessionId}/sets/${setId}`,
        { method: "DELETE" }
      ),
    completeSession: (sessionId: string, body: CompleteSessionInput) =>
      apiRequest<{ session: WorkoutSessionDTO }>(
        `/api/v1/workouts/sessions/${sessionId}/complete`,
        {
          method: "PATCH",
          body: JSON.stringify(body),
        }
      ),
    records: () =>
      apiRequest<{ records: PersonalRecordDTO[] }>("/api/v1/workouts/records"),
  },
  nutrition: {
    foods: (params: { search?: string; isIndian?: boolean; limit?: number } = {}) => {
      const qs = new URLSearchParams();
      if (params.search) qs.set("search", params.search);
      if (params.isIndian) qs.set("isIndian", "true");
      if (params.limit) qs.set("limit", String(params.limit));
      const query = qs.toString();
      return apiRequest<{ foods: FoodDTO[] }>(
        `/api/v1/nutrition/foods${query ? `?${query}` : ""}`
      );
    },
    overview: (date?: string) =>
      apiRequest<NutritionDailyOverviewDTO>(
        `/api/v1/nutrition/overview${date ? `?date=${date}` : ""}`
      ),
    createLog: (body: CreateNutritionLogInput) =>
      apiRequest<{ log: unknown }>("/api/v1/nutrition/logs", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    deleteLog: (logId: string) =>
      apiRequest<{ deletedId: string }>(`/api/v1/nutrition/logs/${logId}`, {
        method: "DELETE",
      }),
    logWater: (body: CreateWaterLogInput) =>
      apiRequest<{ waterLog: WaterLogDTO }>("/api/v1/nutrition/water", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    deleteWater: (waterId: string) =>
      apiRequest<{ deletedId: string }>(`/api/v1/nutrition/water/${waterId}`, {
        method: "DELETE",
      }),
  },
  recovery: {
    overview: () => apiRequest<RecoveryOverviewDTO>("/api/v1/recovery"),
    upsert: (body: UpsertRecoveryLogInput) =>
      apiRequest<{ log: RecoveryLogDTO }>("/api/v1/recovery", {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    deleteLog: (logId: string) =>
      apiRequest<{ deletedId: string }>(`/api/v1/recovery/${logId}`, {
        method: "DELETE",
      }),
  },
  ai: {
    listSessions: () =>
      apiRequest<{ sessions: ChatSessionDTO[] }>("/api/v1/ai/sessions"),
    getSession: (sessionId: string) =>
      apiRequest<{ session: ChatSessionDTO }>(`/api/v1/ai/sessions/${sessionId}`),
    chat: (body: CoachChatInput) =>
      apiRequest<CoachReplyResultDTO>("/api/v1/ai/chat", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    generateWorkoutPlan: (body: AIWorkoutGenerationInput) =>
      apiRequest<{ savedPlanId: string | null; generatedPlan: { title: string; description: string; rationale: string; safetyNotes: string[]; providerUsed: string; usedFallback: boolean; days: Array<{ dayNumber: number; title: string; focusArea: string; estimatedMinutes: number; plannedExercises: Array<{ exerciseId: string; exerciseName: string; targetSets: number; targetReps: string }> }> } }>("/api/v1/ai/workout-plan", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    interpretNutrition: (body: AINutritionInterpretInput) =>
      apiRequest<NutritionInterpretResultDTO>("/api/v1/ai/nutrition/interpret", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    refreshRecommendations: () =>
      apiRequest<AdaptiveRecommendationsRefreshDTO>(
        "/api/v1/ai/recommendations/refresh",
        { method: "POST" }
      ),
    dismissRecommendation: (id: string) =>
      apiRequest<{ dismissedId: string }>(`/api/v1/ai/recommendations/${id}/dismiss`, {
        method: "PATCH",
      }),
  },
  vision: {
    listSessions: () =>
      apiRequest<{ sessions: PoseSessionDTO[] }>("/api/v1/vision/sessions"),
    createSession: (body: CreatePoseSessionInput) =>
      apiRequest<{ session: PoseSessionDTO }>("/api/v1/vision/sessions", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    deleteSession: (id: string) =>
      apiRequest<{ deletedId: string }>(`/api/v1/vision/sessions/${id}`, {
        method: "DELETE",
      }),
  },
  analytics: {
    overview: (days = 30) =>
      apiRequest<AnalyticsOverviewDTO>(`/api/v1/analytics/overview?days=${days}`),
  },
  challenges: {
    overview: () =>
      apiRequest<GamificationOverviewDTO>("/api/v1/challenges"),
    join: (id: string) =>
      apiRequest<{ userChallengeId: string; progress: number }>(
        `/api/v1/challenges/${id}/join`,
        { method: "POST" }
      ),
  },
  notifications: {
    list: () =>
      apiRequest<{ notifications: NotificationDTO[] }>("/api/v1/notifications"),
    markRead: (id: string) =>
      apiRequest<{ id: string; isRead: boolean }>(
        `/api/v1/notifications/${id}/read`,
        { method: "PATCH" }
      ),
    markAllRead: () =>
      apiRequest<{ ok: boolean }>("/api/v1/notifications/read-all", {
        method: "POST",
      }),
  },
  admin: {
    overview: () => apiRequest<AdminOverviewDTO>("/api/v1/admin/overview"),
    listUsers: () =>
      apiRequest<{
        users: Array<{
          id: string;
          name: string;
          email: string;
          role: "USER" | "ADMIN";
          isActive: boolean;
          onboardingCompleted: boolean;
          createdAt: string;
        }>;
      }>("/api/v1/admin/users"),
    updateUser: (userId: string, body: AdminUpdateUserInput) =>
      apiRequest<{ user: unknown }>(`/api/v1/admin/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    createExercise: (body: AdminCreateExerciseInput) =>
      apiRequest<{ exercise: ExerciseDTO }>("/api/v1/admin/exercises", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    createFood: (body: AdminCreateFoodInput) =>
      apiRequest<{ food: FoodDTO }>("/api/v1/admin/foods", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    createChallenge: (body: AdminCreateChallengeInput) =>
      apiRequest<{ challenge: unknown }>("/api/v1/admin/challenges", {
        method: "POST",
        body: JSON.stringify(body),
      }),
  },
};
