import {
  aiNutritionInterpretInputSchema,
  aiWorkoutGenerationInputSchema,
  coachChatInputSchema,
  type AINutritionInterpretInput,
  type AIWorkoutGenerationInput,
  type CoachChatInput,
  type CoachIntent,
} from "@wellora/shared";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { serializeExercise } from "../exercises/exercises.routes.js";

export const aiRouter = Router();

aiRouter.use(authenticate);

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
});

aiRouter.use(aiLimiter);

// Strict Zod contracts validating responses coming back from Python FastAPI
const aiCoachResponseSchema = z.object({
  intent: z.enum([
    "WORKOUT_GENERATION",
    "WORKOUT_ADJUSTMENT",
    "EXERCISE_EXPLANATION",
    "NUTRITION_GUIDANCE",
    "PROGRESS_SUMMARY",
    "GENERAL_COACHING",
    "MEDICAL_RED_FLAG",
  ]),
  reply: z.string().min(1),
  actionItems: z.array(z.string()).default([]),
  suggestedExercises: z.array(z.any()).default([]),
  safetyWarnings: z.array(z.string()).default([]),
  providerUsed: z.string(),
  usedFallback: z.boolean(),
  tokensUsed: z.number().int().default(0),
  latencyMs: z.number().int().default(0),
});

const aiWorkoutPlanResponseSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(600),
  daysPerWeek: z.number().int().min(1).max(7),
  rationale: z.string(),
  safetyNotes: z.array(z.string()).default([]),
  providerUsed: z.string(),
  usedFallback: z.boolean(),
  tokensUsed: z.number().int().default(0),
  latencyMs: z.number().int().default(0),
  days: z.array(
    z.object({
      dayNumber: z.number().int().min(1).max(7),
      title: z.string().min(2).max(100),
      focusArea: z.string().max(120),
      estimatedMinutes: z.number().int().min(10).max(240),
      isRestDay: z.boolean(),
      plannedExercises: z.array(
        z.object({
          exerciseId: z.string().uuid(),
          exerciseName: z.string(),
          orderIndex: z.number().int().min(0),
          targetSets: z.number().int().min(1).max(10),
          targetReps: z.string().min(1).max(30),
          restSeconds: z.number().int().min(10).max(600),
          notes: z.string().nullable().optional(),
        })
      ),
    })
  ),
});

const aiNutritionResponseSchema = z.object({
  items: z.array(
    z.object({
      foodId: z.string().uuid().nullable().optional(),
      name: z.string(),
      quantity: z.number().positive(),
      portionLabel: z.string(),
      calories: z.number().min(0),
      proteinG: z.number().min(0),
      carbsG: z.number().min(0),
      fatG: z.number().min(0),
      isEstimated: z.boolean(),
      needsConfirmation: z.boolean(),
      confidence: z.enum(["HIGH", "MEDIUM", "LOW"]),
      source: z.string(),
    })
  ),
  totalCalories: z.number().min(0),
  totalProteinG: z.number().min(0),
  totalCarbsG: z.number().min(0),
  totalFatG: z.number().min(0),
  clarifyingQuestion: z.string().nullable().optional(),
  safetyWarnings: z.array(z.string()).default([]),
  providerUsed: z.string(),
  usedFallback: z.boolean(),
});

const aiRecommendationsResponseSchema = z.object({
  recommendations: z.array(
    z.object({
      category: z.enum(["TRAINING", "NUTRITION", "RECOVERY", "CONSISTENCY"]),
      title: z.string().min(2),
      summary: z.string().min(2),
      priority: z.enum(["HIGH", "MEDIUM", "LOW"]),
    })
  ),
  progressSummary: z.string().min(2),
  safetyWarnings: z.array(z.string()).default([]),
  providerUsed: z.string(),
  usedFallback: z.boolean(),
});

async function buildUserFitnessContext(userId: string) {
  const now = new Date();
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const tomorrowStart = new Date(todayStart.getTime() + 86400000);
  const weekAgoStart = new Date(todayStart.getTime() - 6 * 86400000);

  const [user, weekSessions, todayNutrition, todayWater, latestRecovery] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: { fitnessProfile: true },
      }),
      prisma.workoutSession.findMany({
        where: {
          userId,
          status: "COMPLETED",
          startedAt: { gte: weekAgoStart, lt: tomorrowStart },
        },
        select: { durationMinutes: true },
      }),
      prisma.nutritionLog.findMany({
        where: { userId, logDate: todayStart },
        include: { items: true },
      }),
      prisma.waterLog.aggregate({
        where: { userId, loggedAt: { gte: todayStart, lt: tomorrowStart } },
        _sum: { amountMl: true },
      }),
      prisma.recoveryLog.findFirst({
        where: { userId },
        orderBy: { logDate: "desc" },
      }),
    ]);

  if (!user) throw AppError.notFound("User account not found");

  const profile = user.fitnessProfile;
  let todayCalories = 0;
  let todayProteinG = 0;
  for (const log of todayNutrition) {
    for (const item of log.items) {
      todayCalories += item.caloriesSnapshot;
      todayProteinG += item.proteinSnapshotG;
    }
  }

  return {
    userId: user.id,
    name: user.name,
    fitnessGoals: profile?.fitnessGoals ?? ["GENERAL_FITNESS"],
    experienceLevel: profile?.experienceLevel ?? "BEGINNER",
    workoutFrequencyPerWeek: profile?.workoutFrequencyPerWeek ?? 3,
    workoutDurationMinutes: profile?.workoutDurationMinutes ?? 45,
    availableEquipment: profile?.availableEquipment ?? ["BODYWEIGHT"],
    workoutLocation: profile?.workoutLocation ?? "HOME",
    dietaryPreferences: profile?.dietaryPreferences ?? ["NONE"],
    exerciseLimitations: profile?.exerciseLimitations ?? [],
    limitationNotes: profile?.limitationNotes ?? null,
    dailyCalorieTarget: profile?.dailyCalorieTarget ?? 2100,
    dailyProteinTargetG: profile?.dailyProteinTargetG ?? 140,
    dailyWaterTargetMl: profile?.dailyWaterTargetMl ?? 2500,
    recentSessionsCount7d: weekSessions.length,
    recentMinutes7d: weekSessions.reduce(
      (sum, s) => sum + (s.durationMinutes ?? 0),
      0
    ),
    todayCalories: Math.round(todayCalories),
    todayProteinG: Math.round(todayProteinG * 10) / 10,
    todayWaterMl: todayWater._sum.amountMl ?? 0,
    latestSleepHours: latestRecovery?.sleepHours ?? null,
    latestSorenessScore: latestRecovery?.sorenessScore ?? null,
  };
}

async function callFastAi<T>(
  path: string,
  payload: unknown,
  schema: z.ZodSchema<T>
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${env.AI_SERVICE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new AppError(
      503,
      "AI_SERVICE_UNAVAILABLE",
      "Wellora AI service is currently unreachable. Verify services/ai is running on port 8000."
    );
  }

  if (!response.ok) {
    throw new AppError(
      502,
      "AI_SERVICE_ERROR",
      `AI service returned status ${response.status}`
    );
  }

  const raw = await response.json();
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "AI service output failed structured schema validation",
      parsed.error.flatten()
    );
  }

  return parsed.data;
}

// ============================================================================
// Chat Sessions & Coach Conversation
// ============================================================================

aiRouter.get("/sessions", async (req, res, next) => {
  try {
    const sessions = await prisma.chatSession.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { updatedAt: "desc" },
      take: 20,
    });

    return res.json({
      success: true,
      data: {
        sessions: sessions.map((s) => ({
          id: s.id,
          title: s.title,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

aiRouter.get("/sessions/:sessionId", async (req, res, next) => {
  try {
    const session = await prisma.chatSession.findUnique({
      where: { id: String(req.params.sessionId) },
      include: {
        messages: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!session) return next(AppError.notFound("Chat session not found"));
    if (session.userId !== req.auth!.userId) return next(AppError.forbidden());

    return res.json({
      success: true,
      data: {
        session: {
          id: session.id,
          title: session.title,
          createdAt: session.createdAt.toISOString(),
          updatedAt: session.updatedAt.toISOString(),
          messages: session.messages.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            intent: m.intent,
            structuredPayload: m.structuredPayload,
            tokensUsed: m.tokensUsed,
            latencyMs: m.latencyMs,
            createdAt: m.createdAt.toISOString(),
          })),
        },
      },
    });
  } catch (err) {
    return next(err);
  }
});

aiRouter.post(
  "/chat",
  validateBody(coachChatInputSchema),
  async (req, res, next) => {
    try {
      const userId = req.auth!.userId;
      const input = req.body as CoachChatInput;

      let session = input.sessionId
        ? await prisma.chatSession.findUnique({
            where: { id: input.sessionId },
            include: {
              messages: { orderBy: { createdAt: "asc" }, take: 12 },
            },
          })
        : null;

      if (input.sessionId && !session) {
        return next(AppError.notFound("Chat session not found"));
      }
      if (session && session.userId !== userId) {
        return next(AppError.forbidden());
      }

      const [context, dbExercises] = await Promise.all([
        buildUserFitnessContext(userId),
        prisma.exercise.findMany({ where: { isActive: true }, take: 50 }),
      ]);

      const exercises = dbExercises.map(serializeExercise);
      const history =
        session?.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })) ?? [];

      const aiResult = await callFastAi(
        "/api/ai/v1/coach",
        {
          message: input.message,
          history,
          context,
          exercises,
        },
        aiCoachResponseSchema
      );

      // Persist session + messages inside PostgreSQL transaction
      const saved = await prisma.$transaction(async (tx) => {
        const activeSession =
          session ??
          (await tx.chatSession.create({
            data: {
              userId,
              title: input.message.slice(0, 60),
            },
          }));

        const userMsg = await tx.chatMessage.create({
          data: {
            chatSessionId: activeSession.id,
            role: "USER",
            content: input.message,
            intent: aiResult.intent,
          },
        });

        const assistantMsg = await tx.chatMessage.create({
          data: {
            chatSessionId: activeSession.id,
            role: "ASSISTANT",
            content: aiResult.reply,
            intent: aiResult.intent,
            structuredPayload: {
              actionItems: aiResult.actionItems,
              suggestedExercises: aiResult.suggestedExercises,
              safetyWarnings: aiResult.safetyWarnings,
              providerUsed: aiResult.providerUsed,
              usedFallback: aiResult.usedFallback,
            } as Prisma.InputJsonValue,
            tokensUsed: aiResult.tokensUsed,
            latencyMs: aiResult.latencyMs,
          },
        });

        await tx.chatSession.update({
          where: { id: activeSession.id },
          data: { updatedAt: new Date() },
        });

        return { activeSession, userMsg, assistantMsg };
      });

      return res.json({
        success: true,
        data: {
          sessionId: saved.activeSession.id,
          userMessage: {
            id: saved.userMsg.id,
            role: saved.userMsg.role,
            content: saved.userMsg.content,
            intent: saved.userMsg.intent,
            structuredPayload: null,
            tokensUsed: null,
            latencyMs: null,
            createdAt: saved.userMsg.createdAt.toISOString(),
          },
          assistantMessage: {
            id: saved.assistantMsg.id,
            role: saved.assistantMsg.role,
            content: saved.assistantMsg.content,
            intent: saved.assistantMsg.intent,
            structuredPayload: {
              actionItems: aiResult.actionItems,
              suggestedExercises: aiResult.suggestedExercises,
              safetyWarnings: aiResult.safetyWarnings,
              providerUsed: aiResult.providerUsed,
              usedFallback: aiResult.usedFallback,
            },
            tokensUsed: saved.assistantMsg.tokensUsed,
            latencyMs: saved.assistantMsg.latencyMs,
            createdAt: saved.assistantMsg.createdAt.toISOString(),
          },
          intent: aiResult.intent as CoachIntent,
          actionItems: aiResult.actionItems,
          suggestedExercises: aiResult.suggestedExercises,
          safetyWarnings: aiResult.safetyWarnings,
          providerUsed: aiResult.providerUsed,
          usedFallback: aiResult.usedFallback,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// ============================================================================
// AI Workout Plan Generation (Validated & Persisted as AI_GENERATED)
// ============================================================================

aiRouter.post(
  "/workout-plan",
  validateBody(aiWorkoutGenerationInputSchema),
  async (req, res, next) => {
    try {
      const userId = req.auth!.userId;
      const input = req.body as AIWorkoutGenerationInput;

      const [context, dbExercises] = await Promise.all([
        buildUserFitnessContext(userId),
        prisma.exercise.findMany({ where: { isActive: true } }),
      ]);

      const aiPlan = await callFastAi(
        "/api/ai/v1/workout-plan",
        {
          goalOverride: input.goalOverride ?? null,
          daysPerWeek: input.daysPerWeek ?? null,
          focusNotes: input.focusNotes ?? null,
          context,
          exercises: dbExercises.map(serializeExercise),
        },
        aiWorkoutPlanResponseSchema
      );

      // Rules-based validation in Express: confirm every exerciseId exists in PostgreSQL
      const validIds = new Set(dbExercises.map((e) => e.id));
      for (const day of aiPlan.days) {
        for (const pe of day.plannedExercises) {
          if (!validIds.has(pe.exerciseId)) {
            return next(
              AppError.badRequest("Generated plan referenced an invalid exercise ID")
            );
          }
        }
      }

      let savedPlanId: string | null = null;
      if (input.savePlan) {
        const created = await prisma.$transaction(async (tx) => {
          await tx.workoutPlan.updateMany({
            where: { userId, isActive: true },
            data: { isActive: false },
          });

          return tx.workoutPlan.create({
            data: {
              userId,
              title: aiPlan.title,
              description: aiPlan.description,
              daysPerWeek: aiPlan.daysPerWeek,
              isActive: true,
              source: "AI_GENERATED",
              days: {
                create: aiPlan.days.map((day) => ({
                  dayNumber: day.dayNumber,
                  title: day.title,
                  focusArea: day.focusArea,
                  estimatedMinutes: day.estimatedMinutes,
                  isRestDay: day.isRestDay,
                  plannedExercises: {
                    create: day.plannedExercises.map((pe) => ({
                      exerciseId: pe.exerciseId,
                      orderIndex: pe.orderIndex,
                      targetSets: pe.targetSets,
                      targetReps: pe.targetReps,
                      restSeconds: pe.restSeconds,
                      notes: pe.notes ?? null,
                    })),
                  },
                })),
              },
            },
          });
        });
        savedPlanId = created.id;
      }

      return res.status(201).json({
        success: true,
        data: {
          savedPlanId,
          generatedPlan: aiPlan,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// ============================================================================
// AI Nutrition Interpretation (Returns Structured Estimates for User Confirmation)
// ============================================================================

aiRouter.post(
  "/nutrition/interpret",
  validateBody(aiNutritionInterpretInputSchema),
  async (req, res, next) => {
    try {
      const userId = req.auth!.userId;
      const input = req.body as AINutritionInterpretInput;

      const [context, foods] = await Promise.all([
        buildUserFitnessContext(userId),
        prisma.food.findMany(),
      ]);

      const interpreted = await callFastAi(
        "/api/ai/v1/nutrition/interpret",
        {
          description: input.description,
          context,
          foods: foods.map((f) => ({
            id: f.id,
            name: f.name,
            slug: f.slug,
            servingLabel: f.servingLabel,
            servingGrams: f.servingGrams,
            calories: f.calories,
            proteinG: f.proteinG,
            carbsG: f.carbsG,
            fatG: f.fatG,
            isIndian: f.isIndian,
          })),
        },
        aiNutritionResponseSchema
      );

      return res.json({
        success: true,
        data: interpreted,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// ============================================================================
// Adaptive Recommendations & Progress Summary Persistence
// ============================================================================

aiRouter.post("/recommendations/refresh", async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const context = await buildUserFitnessContext(userId);

    const aiRecs = await callFastAi(
      "/api/ai/v1/recommendations",
      { context },
      aiRecommendationsResponseSchema
    );

    const persisted = await prisma.$transaction(async (tx) => {
      await tx.aIRecommendation.updateMany({
        where: { userId, isDismissed: false },
        data: { isDismissed: true },
      });

      const createdRows = [];
      for (const rec of aiRecs.recommendations) {
        const row = await tx.aIRecommendation.create({
          data: {
            userId,
            category: rec.category,
            title: rec.title,
            summary: rec.summary,
            structuredPayload: {
              priority: rec.priority,
              providerUsed: aiRecs.providerUsed,
              usedFallback: aiRecs.usedFallback,
            } as Prisma.InputJsonValue,
          },
        });
        createdRows.push(row);
      }
      return createdRows;
    });

    return res.json({
      success: true,
      data: {
        progressSummary: aiRecs.progressSummary,
        providerUsed: aiRecs.providerUsed,
        usedFallback: aiRecs.usedFallback,
        recommendations: persisted.map((r) => ({
          id: r.id,
          category: r.category,
          title: r.title,
          summary: r.summary,
          createdAt: r.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

aiRouter.patch("/recommendations/:id/dismiss", async (req, res, next) => {
  try {
    const existing = await prisma.aIRecommendation.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!existing) return next(AppError.notFound("Recommendation not found"));
    if (existing.userId !== req.auth!.userId) return next(AppError.forbidden());

    await prisma.aIRecommendation.update({
      where: { id: existing.id },
      data: { isDismissed: true },
    });
    return res.json({ success: true, data: { dismissedId: existing.id } });
  } catch (err) {
    return next(err);
  }
});
