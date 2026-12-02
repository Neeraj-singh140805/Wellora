import {
  adminCreateChallengeSchema,
  adminCreateExerciseSchema,
  adminCreateFoodSchema,
  adminUpdateUserSchema,
  type AdminCreateChallengeInput,
  type AdminCreateExerciseInput,
  type AdminCreateFoodInput,
  type AdminOverviewDTO,
  type AdminUpdateUserInput,
} from "@wellora/shared";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate, requireRole } from "../../middleware/auth.js";
import { getRecentErrorEvents } from "../../middleware/errorHandler.js";
import { validateBody } from "../../middleware/validate.js";

export const adminRouter = Router();

// Strictly enforce authentication + ADMIN role on the backend
adminRouter.use(authenticate, requireRole("ADMIN"));

async function recordAudit(
  actorId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata?: Record<string, unknown>
) {
  await prisma.adminAuditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      metadata: (metadata ?? {}) as Prisma.InputJsonValue,
    },
  });
}

adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const [
      users,
      activeUsers,
      exercises,
      foods,
      challenges,
      completedWorkouts,
      aiStats,
      totalRecommendations,
      auditLogs,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.exercise.count({ where: { isActive: true } }),
      prisma.food.count(),
      prisma.challenge.count(),
      prisma.workoutSession.count({ where: { status: "COMPLETED" } }),
      prisma.chatMessage.aggregate({
        where: { role: "ASSISTANT" },
        _count: { id: true },
        _sum: { tokensUsed: true },
        _avg: { latencyMs: true },
      }),
      prisma.aIRecommendation.count(),
      prisma.adminAuditLog.findMany({
        include: { actor: { select: { email: true } } },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    const payload: AdminOverviewDTO = {
      totals: {
        users,
        activeUsers,
        exercises,
        foods,
        challenges,
        completedWorkouts,
      },
      aiUsage: {
        totalMessages: aiStats._count.id,
        totalTokensUsed: aiStats._sum.tokensUsed ?? 0,
        avgLatencyMs: Math.round(aiStats._avg.latencyMs ?? 0),
        totalRecommendations,
      },
      recentErrors: getRecentErrorEvents().slice(0, 20),
      auditLogs: auditLogs.map((a) => ({
        id: a.id,
        actorEmail: a.actor.email,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        createdAt: a.createdAt.toISOString(),
      })),
    };

    return res.json({ success: true, data: payload });
  } catch (err) {
    return next(err);
  }
});

adminRouter.get("/users", async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        onboardingCompleted: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return res.json({
      success: true,
      data: {
        users: users.map((u) => ({
          ...u,
          createdAt: u.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

adminRouter.patch(
  "/users/:userId",
  validateBody(adminUpdateUserSchema),
  async (req, res, next) => {
    try {
      const targetId = String(req.params.userId);
      const input = req.body as AdminUpdateUserInput;
      if (targetId === req.auth!.userId && input.isActive === false) {
        return next(AppError.badRequest("Cannot deactivate your own admin account"));
      }

      const updated = await prisma.user.update({
        where: { id: targetId },
        data: {
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          onboardingCompleted: true,
          createdAt: true,
        },
      });

      await recordAudit(req.auth!.userId, "USER_UPDATED", "User", updated.id, input);

      return res.json({
        success: true,
        data: { user: { ...updated, createdAt: updated.createdAt.toISOString() } },
      });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  "/exercises",
  validateBody(adminCreateExerciseSchema),
  async (req, res, next) => {
    try {
      const input = req.body as AdminCreateExerciseInput;
      const created = await prisma.exercise.create({ data: input });
      await recordAudit(req.auth!.userId, "EXERCISE_CREATED", "Exercise", created.id, {
        slug: created.slug,
      });
      return res.status(201).json({ success: true, data: { exercise: created } });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  "/foods",
  validateBody(adminCreateFoodSchema),
  async (req, res, next) => {
    try {
      const input = req.body as AdminCreateFoodInput;
      const created = await prisma.food.create({
        data: {
          ...input,
          fiberG: input.fiberG ?? null,
        },
      });
      await recordAudit(req.auth!.userId, "FOOD_CREATED", "Food", created.id, {
        slug: created.slug,
      });
      return res.status(201).json({ success: true, data: { food: created } });
    } catch (err) {
      return next(err);
    }
  }
);

adminRouter.post(
  "/challenges",
  validateBody(adminCreateChallengeSchema),
  async (req, res, next) => {
    try {
      const input = req.body as AdminCreateChallengeInput;
      const startDate = new Date();
      const endDate = new Date(startDate.getTime() + input.durationDays * 86400000);
      const created = await prisma.challenge.create({
        data: {
          title: input.title,
          slug: input.slug,
          description: input.description,
          metricType: input.metricType,
          targetValue: input.targetValue,
          startDate,
          endDate,
          status: "ACTIVE",
        },
      });
      await recordAudit(req.auth!.userId, "CHALLENGE_CREATED", "Challenge", created.id, {
        slug: created.slug,
      });
      return res.status(201).json({ success: true, data: { challenge: created } });
    } catch (err) {
      return next(err);
    }
  }
);
