import {
  completeSessionSchema,
  createWorkoutPlanSchema,
  logSetSchema,
  startSessionSchema,
  substituteExerciseSchema,
  updateWorkoutPlanSchema,
  type CompleteSessionInput,
  type CreateWorkoutPlanInput,
  type LogSetInput,
  type PersonalRecordDTO,
  type StartSessionInput,
  type SubstituteExerciseInput,
  type UpdateWorkoutPlanInput,
  type WorkoutPlanDTO,
  type WorkoutSessionDTO,
} from "@wellora/shared";
import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { serializeExercise } from "../exercises/exercises.routes.js";

export const workoutsRouter = Router();

workoutsRouter.use(authenticate);

const planInclude = {
  days: {
    orderBy: { dayNumber: "asc" as const },
    include: {
      plannedExercises: {
        orderBy: { orderIndex: "asc" as const },
        include: { exercise: true },
      },
    },
  },
};

function serializePlan(
  plan: Awaited<ReturnType<typeof prisma.workoutPlan.findFirst<{ include: typeof planInclude }>>>
): WorkoutPlanDTO {
  if (!plan) {
    throw new Error("Cannot serialize null plan");
  }
  return {
    id: plan.id,
    userId: plan.userId,
    title: plan.title,
    description: plan.description,
    source: plan.source,
    isActive: plan.isActive,
    daysPerWeek: plan.daysPerWeek,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
    days: plan.days.map((day) => ({
      id: day.id,
      workoutPlanId: day.workoutPlanId,
      dayNumber: day.dayNumber,
      title: day.title,
      focusArea: day.focusArea,
      estimatedMinutes: day.estimatedMinutes,
      isRestDay: day.isRestDay,
      plannedExercises: day.plannedExercises.map((pe) => ({
        id: pe.id,
        workoutDayId: pe.workoutDayId,
        exerciseId: pe.exerciseId,
        orderIndex: pe.orderIndex,
        targetSets: pe.targetSets,
        targetReps: pe.targetReps,
        targetWeight: pe.targetWeight,
        restSeconds: pe.restSeconds,
        notes: pe.notes,
        exercise: serializeExercise(pe.exercise),
      })),
    })),
  };
}

function serializeSession(session: {
  id: string;
  userId: string;
  workoutPlanId: string | null;
  workoutDayId: string | null;
  title: string;
  status: "IN_PROGRESS" | "COMPLETED" | "ABANDONED";
  startedAt: Date;
  completedAt: Date | null;
  durationMinutes: number | null;
  caloriesBurned: number | null;
  notes: string | null;
  setLogs: Array<{
    id: string;
    workoutSessionId: string;
    exerciseId: string;
    setNumber: number;
    repsCompleted: number;
    weightKg: number | null;
    rpe: number | null;
    isPersonalRecord: boolean;
    completedAt: Date;
    exercise: { name: string };
  }>;
}): WorkoutSessionDTO {
  return {
    id: session.id,
    userId: session.userId,
    workoutPlanId: session.workoutPlanId,
    workoutDayId: session.workoutDayId,
    title: session.title,
    status: session.status,
    startedAt: session.startedAt.toISOString(),
    completedAt: session.completedAt ? session.completedAt.toISOString() : null,
    durationMinutes: session.durationMinutes,
    caloriesBurned: session.caloriesBurned,
    notes: session.notes,
    setLogs: session.setLogs.map((set) => ({
      id: set.id,
      workoutSessionId: set.workoutSessionId,
      exerciseId: set.exerciseId,
      exerciseName: set.exercise.name,
      setNumber: set.setNumber,
      repsCompleted: set.repsCompleted,
      weightKg: set.weightKg,
      rpe: set.rpe,
      isPersonalRecord: set.isPersonalRecord,
      completedAt: set.completedAt.toISOString(),
    })),
  };
}

// ============================================================================
// Workout Plans
// ============================================================================

workoutsRouter.get("/plans", async (req, res, next) => {
  try {
    const plans = await prisma.workoutPlan.findMany({
      where: { userId: req.auth!.userId },
      include: planInclude,
      orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
    });

    return res.json({
      success: true,
      data: { plans: plans.map(serializePlan) },
    });
  } catch (err) {
    return next(err);
  }
});

workoutsRouter.post(
  "/plans",
  validateBody(createWorkoutPlanSchema),
  async (req, res, next) => {
    try {
      const input = req.body as CreateWorkoutPlanInput;
      const userId = req.auth!.userId;

      const plan = await prisma.$transaction(async (tx) => {
        if (input.isActive) {
          await tx.workoutPlan.updateMany({
            where: { userId, isActive: true },
            data: { isActive: false },
          });
        }

        return tx.workoutPlan.create({
          data: {
            userId,
            title: input.title,
            description: input.description ?? null,
            daysPerWeek: input.daysPerWeek,
            isActive: input.isActive,
            source: "MANUAL",
            days: {
              create: input.days.map((day) => ({
                dayNumber: day.dayNumber,
                title: day.title,
                focusArea: day.focusArea ?? null,
                estimatedMinutes: day.estimatedMinutes,
                isRestDay: day.isRestDay,
                plannedExercises: {
                  create: day.plannedExercises.map((pe) => ({
                    exerciseId: pe.exerciseId,
                    orderIndex: pe.orderIndex,
                    targetSets: pe.targetSets,
                    targetReps: pe.targetReps,
                    targetWeight: pe.targetWeight ?? null,
                    restSeconds: pe.restSeconds,
                    notes: pe.notes ?? null,
                  })),
                },
              })),
            },
          },
          include: planInclude,
        });
      });

      return res.status(201).json({
        success: true,
        data: { plan: serializePlan(plan) },
      });
    } catch (err) {
      return next(err);
    }
  }
);

workoutsRouter.post("/plans/starter", async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const profile = await prisma.fitnessProfile.findUnique({
      where: { userId },
    });

    const equipment = profile?.availableEquipment ?? ["BODYWEIGHT"];
    const allowedEquipment = Array.from(new Set([...equipment, "BODYWEIGHT", "YOGA_MAT"]));

    const exercises = await prisma.exercise.findMany({
      where: {
        isActive: true,
        equipment: { in: allowedEquipment },
      },
      orderBy: { name: "asc" },
    });

    if (exercises.length === 0) {
      return next(AppError.badRequest("No exercises available to build starter plan"));
    }

    const pickBy = (muscles: string[], fallbackCategory: string, count: number) => {
      const matched = exercises.filter((e) =>
        muscles.includes(e.primaryMuscle) || e.category === fallbackCategory
      );
      return (matched.length >= count ? matched : exercises).slice(0, count);
    };

    const daysCount = Math.min(5, Math.max(2, profile?.workoutFrequencyPerWeek ?? 3));
    const estMinutes = profile?.workoutDurationMinutes ?? 45;

    const templates = [
      {
        title: "Upper Body & Push/Pull",
        focusArea: "Chest, Back, Shoulders",
        items: pickBy(["Chest", "Back", "Shoulders"], "STRENGTH", 4),
      },
      {
        title: "Lower Body & Core Stability",
        focusArea: "Quads, Glutes, Hamstrings, Core",
        items: pickBy(["Quads", "Glutes", "Hamstrings", "Core"], "STRENGTH", 4),
      },
      {
        title: "Conditioning & Full-Body Flow",
        focusArea: "Cardiovascular, Mobility, Core",
        items: pickBy(["Full Body", "Core", "Cardiovascular"], "CARDIO", 4),
      },
      {
        title: "Strength & Posterior Chain",
        focusArea: "Hamstrings, Back, Glutes",
        items: pickBy(["Hamstrings", "Back", "Glutes"], "HYPERTROPHY", 4),
      },
      {
        title: "Athletic Mobility & Core",
        focusArea: "Mobility, Core, Shoulders",
        items: pickBy(["Core", "Shoulders", "Full Body"], "MOBILITY", 4),
      },
    ];

    const plan = await prisma.$transaction(async (tx) => {
      await tx.workoutPlan.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      });

      return tx.workoutPlan.create({
        data: {
          userId,
          title: `${daysCount}-Day ${profile?.workoutLocation ?? "HOME"} Foundation Split`,
          description: "Starter split calibrated from your onboarding equipment and schedule.",
          daysPerWeek: daysCount,
          isActive: true,
          source: "MANUAL",
          days: {
            create: templates.slice(0, daysCount).map((tpl, idx) => ({
              dayNumber: idx + 1,
              title: tpl.title,
              focusArea: tpl.focusArea,
              estimatedMinutes: estMinutes,
              isRestDay: false,
              plannedExercises: {
                create: tpl.items.map((ex, orderIndex) => ({
                  exerciseId: ex.id,
                  orderIndex,
                  targetSets: profile?.experienceLevel === "BEGINNER" ? 3 : 4,
                  targetReps: ex.category === "CARDIO" ? "30-45s" : "8-12",
                  restSeconds: ex.category === "CARDIO" ? 45 : 75,
                })),
              },
            })),
          },
        },
        include: planInclude,
      });
    });

    return res.status(201).json({
      success: true,
      data: { plan: serializePlan(plan) },
    });
  } catch (err) {
    return next(err);
  }
});

workoutsRouter.patch(
  "/plans/:planId",
  validateBody(updateWorkoutPlanSchema),
  async (req, res, next) => {
    try {
      const input = req.body as UpdateWorkoutPlanInput;
      const userId = req.auth!.userId;
      const planId = String(req.params.planId);
      const existing = await prisma.workoutPlan.findUnique({
        where: { id: planId },
      });

      if (!existing) return next(AppError.notFound("Workout plan not found"));
      if (existing.userId !== userId) return next(AppError.forbidden());

      const updated = await prisma.$transaction(async (tx) => {
        if (input.isActive) {
          await tx.workoutPlan.updateMany({
            where: { userId, isActive: true, id: { not: existing.id } },
            data: { isActive: false },
          });
        }

        if (input.days) {
          await tx.workoutDay.deleteMany({
            where: { workoutPlanId: existing.id },
          });
        }

        return tx.workoutPlan.update({
          where: { id: existing.id },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.daysPerWeek !== undefined ? { daysPerWeek: input.daysPerWeek } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            ...(input.days
              ? {
                  days: {
                    create: input.days.map((day) => ({
                      dayNumber: day.dayNumber,
                      title: day.title,
                      focusArea: day.focusArea ?? null,
                      estimatedMinutes: day.estimatedMinutes,
                      isRestDay: day.isRestDay,
                      plannedExercises: {
                        create: day.plannedExercises.map((pe) => ({
                          exerciseId: pe.exerciseId,
                          orderIndex: pe.orderIndex,
                          targetSets: pe.targetSets,
                          targetReps: pe.targetReps,
                          targetWeight: pe.targetWeight ?? null,
                          restSeconds: pe.restSeconds,
                          notes: pe.notes ?? null,
                        })),
                      },
                    })),
                  },
                }
              : {}),
          },
          include: planInclude,
        });
      });

      return res.json({
        success: true,
        data: { plan: serializePlan(updated) },
      });
    } catch (err) {
      return next(err);
    }
  }
);

workoutsRouter.delete("/plans/:planId", async (req, res, next) => {
  try {
    const existing = await prisma.workoutPlan.findUnique({
      where: { id: req.params.planId },
    });
    if (!existing) return next(AppError.notFound("Workout plan not found"));
    if (existing.userId !== req.auth!.userId) return next(AppError.forbidden());

    await prisma.workoutPlan.delete({ where: { id: existing.id } });
    return res.json({ success: true, data: { deletedId: existing.id } });
  } catch (err) {
    return next(err);
  }
});

workoutsRouter.patch(
  "/planned-exercises/:plannedExerciseId/substitute",
  validateBody(substituteExerciseSchema),
  async (req, res, next) => {
    try {
      const input = req.body as SubstituteExerciseInput;
      const plannedExerciseId = String(req.params.plannedExerciseId);
      const planned = await prisma.plannedExercise.findUnique({
        where: { id: plannedExerciseId },
        include: {
          workoutDay: {
            include: { workoutPlan: true },
          },
        },
      });

      if (!planned) {
        return next(AppError.notFound("Planned exercise not found"));
      }
      if (planned.workoutDay.workoutPlan.userId !== req.auth!.userId) {
        return next(AppError.forbidden());
      }

      const replacement = await prisma.exercise.findUnique({
        where: { id: input.newExerciseId },
      });
      if (!replacement || !replacement.isActive) {
        return next(AppError.notFound("Replacement exercise not found"));
      }

      const updated = await prisma.plannedExercise.update({
        where: { id: planned.id },
        data: {
          exerciseId: replacement.id,
          ...(input.targetSets !== undefined ? { targetSets: input.targetSets } : {}),
          ...(input.targetReps !== undefined ? { targetReps: input.targetReps } : {}),
          ...(input.restSeconds !== undefined ? { restSeconds: input.restSeconds } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
        include: { exercise: true },
      });

      return res.json({
        success: true,
        data: {
          plannedExercise: {
            id: updated.id,
            workoutDayId: updated.workoutDayId,
            exerciseId: updated.exerciseId,
            orderIndex: updated.orderIndex,
            targetSets: updated.targetSets,
            targetReps: updated.targetReps,
            targetWeight: updated.targetWeight,
            restSeconds: updated.restSeconds,
            notes: updated.notes,
            exercise: serializeExercise(updated.exercise),
          },
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// ============================================================================
// Workout Sessions, Set Logs & Personal Records
// ============================================================================

const sessionInclude = {
  setLogs: {
    orderBy: [{ completedAt: "asc" as const }, { setNumber: "asc" as const }],
    include: { exercise: { select: { name: true } } },
  },
};

workoutsRouter.get("/sessions", async (req, res, next) => {
  try {
    const sessions = await prisma.workoutSession.findMany({
      where: { userId: req.auth!.userId },
      include: sessionInclude,
      orderBy: { startedAt: "desc" },
      take: 30,
    });

    return res.json({
      success: true,
      data: { sessions: sessions.map(serializeSession) },
    });
  } catch (err) {
    return next(err);
  }
});

workoutsRouter.post(
  "/sessions",
  validateBody(startSessionSchema),
  async (req, res, next) => {
    try {
      const input = req.body as StartSessionInput;
      const userId = req.auth!.userId;

      if (input.workoutPlanId) {
        const plan = await prisma.workoutPlan.findUnique({
          where: { id: input.workoutPlanId },
        });
        if (!plan || plan.userId !== userId) {
          return next(AppError.forbidden("Invalid workout plan ownership"));
        }
      }

      const session = await prisma.workoutSession.create({
        data: {
          userId,
          title: input.title,
          workoutPlanId: input.workoutPlanId ?? null,
          workoutDayId: input.workoutDayId ?? null,
          status: "IN_PROGRESS",
        },
        include: sessionInclude,
      });

      return res.status(201).json({
        success: true,
        data: { session: serializeSession(session) },
      });
    } catch (err) {
      return next(err);
    }
  }
);

workoutsRouter.post(
  "/sessions/:sessionId/sets",
  validateBody(logSetSchema),
  async (req, res, next) => {
    try {
      const input = req.body as LogSetInput;
      const userId = req.auth!.userId;

      const sessionId = String(req.params.sessionId);
      const session = await prisma.workoutSession.findUnique({
        where: { id: sessionId },
      });
      if (!session) return next(AppError.notFound("Workout session not found"));
      if (session.userId !== userId) return next(AppError.forbidden());

      const exercise = await prisma.exercise.findUnique({
        where: { id: input.exerciseId },
      });
      if (!exercise) return next(AppError.notFound("Exercise not found"));

      // Check existing user history for PR detection
      const previousBest = await prisma.setLog.findFirst({
        where: {
          exerciseId: input.exerciseId,
          workoutSession: { userId },
          NOT: { workoutSessionId: session.id, setNumber: input.setNumber },
        },
        orderBy: [{ weightKg: "desc" }, { repsCompleted: "desc" }],
      });

      const currentWeight = input.weightKg ?? 0;
      const prevWeight = previousBest?.weightKg ?? 0;
      const isPersonalRecord =
        !previousBest ||
        (currentWeight > 0 && currentWeight > prevWeight) ||
        (currentWeight === prevWeight && input.repsCompleted > previousBest.repsCompleted);

      const setLog = await prisma.setLog.upsert({
        where: {
          workoutSessionId_exerciseId_setNumber: {
            workoutSessionId: session.id,
            exerciseId: input.exerciseId,
            setNumber: input.setNumber,
          },
        },
        create: {
          workoutSessionId: session.id,
          exerciseId: input.exerciseId,
          setNumber: input.setNumber,
          repsCompleted: input.repsCompleted,
          weightKg: input.weightKg ?? null,
          rpe: input.rpe ?? null,
          isPersonalRecord,
        },
        update: {
          repsCompleted: input.repsCompleted,
          weightKg: input.weightKg ?? null,
          rpe: input.rpe ?? null,
          isPersonalRecord,
          completedAt: new Date(),
        },
        include: { exercise: { select: { name: true } } },
      });

      return res.status(201).json({
        success: true,
        data: {
          setLog: {
            id: setLog.id,
            workoutSessionId: setLog.workoutSessionId,
            exerciseId: setLog.exerciseId,
            exerciseName: setLog.exercise.name,
            setNumber: setLog.setNumber,
            repsCompleted: setLog.repsCompleted,
            weightKg: setLog.weightKg,
            rpe: setLog.rpe,
            isPersonalRecord: setLog.isPersonalRecord,
            completedAt: setLog.completedAt.toISOString(),
          },
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

workoutsRouter.delete("/sessions/:sessionId/sets/:setId", async (req, res, next) => {
  try {
    const setLog = await prisma.setLog.findUnique({
      where: { id: req.params.setId },
      include: { workoutSession: true },
    });
    if (!setLog || setLog.workoutSessionId !== req.params.sessionId) {
      return next(AppError.notFound("Set log not found"));
    }
    if (setLog.workoutSession.userId !== req.auth!.userId) {
      return next(AppError.forbidden());
    }

    await prisma.setLog.delete({ where: { id: setLog.id } });
    return res.json({ success: true, data: { deletedId: setLog.id } });
  } catch (err) {
    return next(err);
  }
});

workoutsRouter.patch(
  "/sessions/:sessionId/complete",
  validateBody(completeSessionSchema),
  async (req, res, next) => {
    try {
      const input = req.body as CompleteSessionInput;
      const userId = req.auth!.userId;

      const sessionId = String(req.params.sessionId);
      const existing = await prisma.workoutSession.findUnique({
        where: { id: sessionId },
        include: { _count: { select: { setLogs: true } } },
      });

      if (!existing) return next(AppError.notFound("Workout session not found"));
      if (existing.userId !== userId) return next(AppError.forbidden());

      const completedAt = new Date();
      const computedDuration =
        input.durationMinutes ??
        Math.max(1, Math.round((completedAt.getTime() - existing.startedAt.getTime()) / 60000));

      const estimatedCalories =
        input.caloriesBurned ??
        (input.status === "COMPLETED"
          ? Math.max(40, Math.round(computedDuration * 6.2 + existing._count.setLogs * 8))
          : 0);

      const session = await prisma.$transaction(async (tx) => {
        const updated = await tx.workoutSession.update({
          where: { id: existing.id },
          data: {
            status: input.status,
            completedAt,
            durationMinutes: computedDuration,
            caloriesBurned: estimatedCalories,
            notes: input.notes ?? existing.notes,
          },
          include: sessionInclude,
        });

        if (input.status === "COMPLETED") {
          const firstWorkoutAch = await tx.achievement.findUnique({
            where: { code: "FIRST_WORKOUT" },
          });
          if (firstWorkoutAch) {
            await tx.userAchievement.upsert({
              where: {
                userId_achievementId: {
                  userId,
                  achievementId: firstWorkoutAch.id,
                },
              },
              create: { userId, achievementId: firstWorkoutAch.id },
              update: {},
            });
          }
        }

        return updated;
      });

      return res.json({
        success: true,
        data: { session: serializeSession(session) },
      });
    } catch (err) {
      return next(err);
    }
  }
);

workoutsRouter.get("/records", async (req, res, next) => {
  try {
    const logs = await prisma.setLog.findMany({
      where: {
        workoutSession: {
          userId: req.auth!.userId,
          status: "COMPLETED",
        },
      },
      include: {
        exercise: {
          select: { id: true, name: true, primaryMuscle: true },
        },
      },
      orderBy: { completedAt: "desc" },
    });

    const recordMap = new Map<string, PersonalRecordDTO>();

    for (const log of logs) {
      const weight = log.weightKg ?? null;
      const e1rm =
        weight !== null && weight > 0
          ? Math.round(weight * (1 + log.repsCompleted / 30) * 10) / 10
          : null;

      const existing = recordMap.get(log.exerciseId);
      if (!existing) {
        recordMap.set(log.exerciseId, {
          exerciseId: log.exerciseId,
          exerciseName: log.exercise.name,
          primaryMuscle: log.exercise.primaryMuscle,
          maxWeightKg: weight,
          bestReps: log.repsCompleted,
          estimatedOneRepMaxKg: e1rm,
          achievedAt: log.completedAt.toISOString(),
        });
        continue;
      }

      const betterE1rm =
        (e1rm ?? 0) > (existing.estimatedOneRepMaxKg ?? 0) ||
        ((e1rm ?? 0) === (existing.estimatedOneRepMaxKg ?? 0) &&
          log.repsCompleted > existing.bestReps);

      if (betterE1rm) {
        recordMap.set(log.exerciseId, {
          ...existing,
          maxWeightKg:
            weight !== null && (existing.maxWeightKg === null || weight > existing.maxWeightKg)
              ? weight
              : existing.maxWeightKg,
          bestReps: Math.max(existing.bestReps, log.repsCompleted),
          estimatedOneRepMaxKg: e1rm ?? existing.estimatedOneRepMaxKg,
          achievedAt: log.completedAt.toISOString(),
        });
      }
    }

    return res.json({
      success: true,
      data: { records: Array.from(recordMap.values()) },
    });
  } catch (err) {
    return next(err);
  }
});
