import {
  upsertRecoveryLogSchema,
  type RecoveryOverviewDTO,
  type UpsertRecoveryLogInput,
} from "@wellora/shared";
import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";

export const recoveryRouter = Router();

recoveryRouter.use(authenticate);

function parseDateOnly(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

recoveryRouter.get("/", async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const now = new Date();
    const todayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const tomorrowStart = new Date(todayStart.getTime() + 86400000);
    const sevenDaysAgo = new Date(todayStart.getTime() - 6 * 86400000);

    const [logs, recentSessions, todayWater, profile] = await Promise.all([
      prisma.recoveryLog.findMany({
        where: { userId },
        orderBy: { logDate: "desc" },
        take: 30,
      }),
      prisma.workoutSession.findMany({
        where: {
          userId,
          status: "COMPLETED",
          startedAt: { gte: sevenDaysAgo, lt: tomorrowStart },
        },
        select: { startedAt: true },
      }),
      prisma.waterLog.aggregate({
        where: {
          userId,
          loggedAt: { gte: todayStart, lt: tomorrowStart },
        },
        _sum: { amountMl: true },
      }),
      prisma.fitnessProfile.findUnique({ where: { userId } }),
    ]);

    const daySet = new Set(recentSessions.map((s) => s.startedAt.toISOString().slice(0, 10)));
    let consecutiveTrainingDays = 0;
    for (let i = 0; i < 7; i++) {
      const key = new Date(todayStart.getTime() - i * 86400000)
        .toISOString()
        .slice(0, 10);
      if (daySet.has(key)) {
        consecutiveTrainingDays += 1;
      } else if (i === 0) {
        continue;
      } else {
        break;
      }
    }

    const latest = logs[0] ?? null;
    const latestSleepHours = latest?.sleepHours ?? null;
    const latestSorenessScore = latest?.sorenessScore ?? null;
    const todayWaterMl = todayWater._sum.amountMl ?? 0;
    const freqTarget = profile?.workoutFrequencyPerWeek ?? 4;

    let readinessLabel: RecoveryOverviewDTO["restDaySuggestion"]["readinessLabel"] =
      "READY_TO_TRAIN";
    let shouldRest = false;
    let reason =
      "Your recent check-ins and training cadence indicate readiness for a normal planned session.";

    if (
      (latestSorenessScore !== null && latestSorenessScore >= 8) ||
      (latestSleepHours !== null && latestSleepHours < 5.5) ||
      consecutiveTrainingDays >= Math.min(6, freqTarget + 1)
    ) {
      shouldRest = true;
      readinessLabel = "REST_RECOMMENDED";
      reason =
        latestSorenessScore !== null && latestSorenessScore >= 8
          ? `High self-reported soreness (${latestSorenessScore}/10) suggests taking a dedicated recovery day.`
          : latestSleepHours !== null && latestSleepHours < 5.5
            ? `Short sleep (${latestSleepHours}h) logged — prioritize sleep recovery and light hydration today.`
            : `${consecutiveTrainingDays} consecutive training days logged; scheduling a rest day supports adaptation.`;
    } else if (
      (latestSorenessScore !== null && latestSorenessScore >= 6) ||
      latest?.energyLevel === "LOW"
    ) {
      readinessLabel = "LIGHT_ACTIVITY";
      reason =
        "Moderate soreness or lower energy logged. Consider mobility work, walking, or reduced working sets.";
    }

    const payload: RecoveryOverviewDTO = {
      logs: logs.map((l) => ({
        id: l.id,
        logDate: l.logDate.toISOString().slice(0, 10),
        sleepHours: l.sleepHours,
        sleepQuality: l.sleepQuality,
        energyLevel: l.energyLevel,
        sorenessScore: l.sorenessScore,
        stressScore: l.stressScore,
        notes: l.notes,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
      })),
      restDaySuggestion: {
        shouldRest,
        readinessLabel,
        reason,
        disclaimer:
          "Self-reported wellness indicators are for training guidance only and are not medical measurements.",
        metricsUsed: {
          consecutiveTrainingDays,
          latestSleepHours,
          latestSorenessScore,
          todayWaterMl,
        },
      },
    };

    return res.json({ success: true, data: payload });
  } catch (err) {
    return next(err);
  }
});

recoveryRouter.put(
  "/",
  validateBody(upsertRecoveryLogSchema),
  async (req, res, next) => {
    try {
      const input = req.body as UpsertRecoveryLogInput;
      const userId = req.auth!.userId;
      const logDate = parseDateOnly(input.logDate);

      const saved = await prisma.recoveryLog.upsert({
        where: {
          userId_logDate: { userId, logDate },
        },
        create: {
          userId,
          logDate,
          sleepHours: input.sleepHours ?? null,
          sleepQuality: input.sleepQuality ?? null,
          energyLevel: input.energyLevel ?? null,
          sorenessScore: input.sorenessScore ?? null,
          stressScore: input.stressScore ?? null,
          notes: input.notes ?? null,
        },
        update: {
          sleepHours: input.sleepHours ?? null,
          sleepQuality: input.sleepQuality ?? null,
          energyLevel: input.energyLevel ?? null,
          sorenessScore: input.sorenessScore ?? null,
          stressScore: input.stressScore ?? null,
          notes: input.notes ?? null,
        },
      });

      return res.json({
        success: true,
        data: {
          log: {
            id: saved.id,
            logDate: saved.logDate.toISOString().slice(0, 10),
            sleepHours: saved.sleepHours,
            sleepQuality: saved.sleepQuality,
            energyLevel: saved.energyLevel,
            sorenessScore: saved.sorenessScore,
            stressScore: saved.stressScore,
            notes: saved.notes,
            createdAt: saved.createdAt.toISOString(),
            updatedAt: saved.updatedAt.toISOString(),
          },
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

recoveryRouter.delete("/:logId", async (req, res, next) => {
  try {
    const existing = await prisma.recoveryLog.findUnique({
      where: { id: req.params.logId },
    });
    if (!existing) return next(AppError.notFound("Recovery log not found"));
    if (existing.userId !== req.auth!.userId) return next(AppError.forbidden());

    await prisma.recoveryLog.delete({ where: { id: existing.id } });
    return res.json({ success: true, data: { deletedId: existing.id } });
  } catch (err) {
    return next(err);
  }
});
