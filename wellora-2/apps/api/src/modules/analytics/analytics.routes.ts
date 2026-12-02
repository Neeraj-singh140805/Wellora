import type { AnalyticsOverviewDTO, PersonalRecordDTO } from "@wellora/shared";
import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";

export const analyticsRouter = Router();

analyticsRouter.use(authenticate);

function computeStreaks(dayKeysSortedAsc: string[], todayKey: string) {
  if (dayKeysSortedAsc.length === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0 };
  }

  const daySet = new Set(dayKeysSortedAsc);
  let longest = 0;
  let currentRun = 0;

  // Iterate calendar days from first logged day to today
  const start = new Date(`${dayKeysSortedAsc[0]}T00:00:00.000Z`);
  const end = new Date(`${todayKey}T00:00:00.000Z`);
  for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86400000)) {
    const k = d.toISOString().slice(0, 10);
    if (daySet.has(k)) {
      currentRun += 1;
      longest = Math.max(longest, currentRun);
    } else {
      currentRun = 0;
    }
  }

  // Current streak ending today or yesterday
  let currentStreak = 0;
  for (let i = 0; i < 365; i++) {
    const k = new Date(end.getTime() - i * 86400000).toISOString().slice(0, 10);
    if (daySet.has(k)) {
      currentStreak += 1;
    } else if (i === 0) {
      continue;
    } else {
      break;
    }
  }

  return { currentStreakDays: currentStreak, longestStreakDays: longest };
}

analyticsRouter.get("/overview", async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const rangeDays = Math.min(
      90,
      Math.max(7, Number.parseInt(String(req.query.days ?? "30"), 10) || 30)
    );

    const now = new Date();
    const todayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const tomorrowStart = new Date(todayStart.getTime() + 86400000);
    const rangeStart = new Date(todayStart.getTime() - (rangeDays - 1) * 86400000);
    const todayKey = todayStart.toISOString().slice(0, 10);

    const [profile, sessionsInRange, allCompletedSessions, nutritionLogs] =
      await Promise.all([
        prisma.fitnessProfile.findUnique({ where: { userId } }),
        prisma.workoutSession.findMany({
          where: {
            userId,
            status: "COMPLETED",
            startedAt: { gte: rangeStart, lt: tomorrowStart },
          },
          include: {
            setLogs: {
              include: {
                exercise: {
                  select: { id: true, name: true, primaryMuscle: true },
                },
              },
            },
          },
          orderBy: { startedAt: "asc" },
        }),
        prisma.workoutSession.findMany({
          where: { userId, status: "COMPLETED" },
          include: {
            setLogs: {
              include: {
                exercise: {
                  select: { id: true, name: true, primaryMuscle: true },
                },
              },
            },
          },
          orderBy: { startedAt: "asc" },
        }),
        prisma.nutritionLog.findMany({
          where: {
            userId,
            logDate: { gte: rangeStart, lt: tomorrowStart },
          },
          include: { items: true },
          orderBy: { logDate: "asc" },
        }),
      ]);

    const weeklyTarget = profile?.workoutFrequencyPerWeek ?? 3;
    const weeksInRange = Math.max(1, Math.round(rangeDays / 7));
    const targetSessionsInRange = weeklyTarget * weeksInRange;

    // Weekly buckets
    const weekBuckets = new Map<
      string,
      { sessions: number; minutes: number; volumeKg: number }
    >();
    let totalVolumeKg = 0;
    let totalTrainingMinutes = 0;

    // Strength progression per exercise
    const strengthMap = new Map<
      string,
      {
        exerciseName: string;
        byDate: Map<string, { maxWeightKg: number; e1rm: number; volumeKg: number }>;
      }
    >();

    for (const session of sessionsInRange) {
      const d = session.startedAt;
      const dayOfWeek = (d.getUTCDay() + 6) % 7; // Monday = 0
      const weekMonday = new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dayOfWeek)
      );
      const weekLabel = weekMonday.toISOString().slice(5, 10);
      const dateKey = d.toISOString().slice(0, 10);

      let sessionVol = 0;
      for (const s of session.setLogs) {
        const w = s.weightKg ?? 0;
        const setVol = w * s.repsCompleted;
        sessionVol += setVol;

        if (w > 0) {
          const e1rm = Math.round(w * (1 + s.repsCompleted / 30) * 10) / 10;
          let exEntry = strengthMap.get(s.exerciseId);
          if (!exEntry) {
            exEntry = { exerciseName: s.exercise.name, byDate: new Map() };
            strengthMap.set(s.exerciseId, exEntry);
          }
          const cur = exEntry.byDate.get(dateKey);
          exEntry.byDate.set(dateKey, {
            maxWeightKg: Math.max(cur?.maxWeightKg ?? 0, w),
            e1rm: Math.max(cur?.e1rm ?? 0, e1rm),
            volumeKg: Math.round(((cur?.volumeKg ?? 0) + setVol) * 10) / 10,
          });
        }
      }

      totalVolumeKg += sessionVol;
      const mins = session.durationMinutes ?? 0;
      totalTrainingMinutes += mins;

      const curWeek = weekBuckets.get(weekLabel) ?? {
        sessions: 0,
        minutes: 0,
        volumeKg: 0,
      };
      curWeek.sessions += 1;
      curWeek.minutes += mins;
      curWeek.volumeKg = Math.round(curWeek.volumeKg + sessionVol);
      weekBuckets.set(weekLabel, curWeek);
    }

    // All-time streaks & PRs
    const allDayKeys = Array.from(
      new Set(allCompletedSessions.map((s) => s.startedAt.toISOString().slice(0, 10)))
    ).sort();
    const { currentStreakDays, longestStreakDays } = computeStreaks(
      allDayKeys,
      todayKey
    );

    const prMap = new Map<string, PersonalRecordDTO>();
    for (const session of allCompletedSessions) {
      for (const s of session.setLogs) {
        const w = s.weightKg ?? null;
        const e1rm =
          w !== null && w > 0
            ? Math.round(w * (1 + s.repsCompleted / 30) * 10) / 10
            : null;
        const prev = prMap.get(s.exerciseId);
        if (!prev || (e1rm ?? 0) > (prev.estimatedOneRepMaxKg ?? 0)) {
          prMap.set(s.exerciseId, {
            exerciseId: s.exerciseId,
            exerciseName: s.exercise.name,
            primaryMuscle: s.exercise.primaryMuscle,
            maxWeightKg: w,
            bestReps: s.repsCompleted,
            estimatedOneRepMaxKg: e1rm,
            achievedAt: s.completedAt.toISOString(),
          });
        }
      }
    }

    // Nutrition history by date
    const nutritionMap = new Map<
      string,
      { calories: number; proteinG: number; carbsG: number; fatG: number }
    >();
    for (const log of nutritionLogs) {
      const k = log.logDate.toISOString().slice(0, 10);
      const cur = nutritionMap.get(k) ?? {
        calories: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
      };
      for (const item of log.items) {
        cur.calories += item.caloriesSnapshot;
        cur.proteinG += item.proteinSnapshotG;
        cur.carbsG += item.carbsSnapshotG;
        cur.fatG += item.fatSnapshotG;
      }
      nutritionMap.set(k, {
        calories: Math.round(cur.calories),
        proteinG: Math.round(cur.proteinG * 10) / 10,
        carbsG: Math.round(cur.carbsG * 10) / 10,
        fatG: Math.round(cur.fatG * 10) / 10,
      });
    }

    const nutritionHistory = Array.from(nutritionMap.entries()).map(([date, v]) => ({
      date,
      ...v,
    }));
    const avgDailyCalories =
      nutritionHistory.length > 0
        ? Math.round(
            nutritionHistory.reduce((s, d) => s + d.calories, 0) /
              nutritionHistory.length
          )
        : 0;

    const sevenDaysAgo = new Date(todayStart.getTime() - 6 * 86400000);
    const weeklySessionsActual = sessionsInRange.filter(
      (s) => s.startedAt >= sevenDaysAgo
    ).length;

    const consistencyPercent = Math.min(
      100,
      Math.round(
        (sessionsInRange.length / Math.max(1, targetSessionsInRange)) * 100
      )
    );

    const highlights: string[] = [];
    if (sessionsInRange.length === 0) {
      highlights.push("No completed sessions in this window yet — log your first workout to unlock volume and strength curves.");
    } else {
      highlights.push(
        `Completed ${sessionsInRange.length} workout(s) totaling ${totalTrainingMinutes} minutes and ${Math.round(totalVolumeKg)} kg volume.`
      );
    }
    if (nutritionHistory.length > 0) {
      highlights.push(
        `Average logged intake: ${avgDailyCalories} kcal/day across ${nutritionHistory.length} tracked day(s).`
      );
    }
    if (prMap.size > 0) {
      highlights.push(`Tracking ${prMap.size} exercise personal record(s).`);
    }

    const overview: AnalyticsOverviewDTO = {
      rangeDays,
      consistency: {
        completedSessionsInRange: sessionsInRange.length,
        targetSessionsInRange,
        consistencyPercent,
        currentStreakDays,
        longestStreakDays,
        totalVolumeKg: Math.round(totalVolumeKg),
        totalTrainingMinutes,
      },
      weeklyFrequency: Array.from(weekBuckets.entries()).map(
        ([weekLabel, val]) => ({
          weekLabel,
          ...val,
        })
      ),
      strengthProgression: Array.from(strengthMap.entries()).map(
        ([exerciseId, val]) => ({
          exerciseId,
          exerciseName: val.exerciseName,
          points: Array.from(val.byDate.entries()).map(([date, pt]) => ({
            date,
            maxWeightKg: pt.maxWeightKg,
            estimatedOneRepMaxKg: pt.e1rm,
            volumeKg: pt.volumeKg,
          })),
        })
      ),
      nutritionHistory,
      goalProgress: {
        weeklySessionsTarget: weeklyTarget,
        weeklySessionsActual,
        dailyCalorieTarget: profile?.dailyCalorieTarget ?? 2100,
        avgDailyCalories,
        currentWeightKg: profile?.weightKg ?? null,
        targetWeightKg: profile?.targetWeightKg ?? null,
      },
      personalRecords: Array.from(prMap.values()),
      weeklyReport: {
        summary: `Last ${rangeDays} days: ${consistencyPercent}% plan consistency (${sessionsInRange.length}/${targetSessionsInRange} sessions), ${currentStreakDays}-day active streak.`,
        highlights,
        generatedAt: new Date().toISOString(),
      },
    };

    return res.json({ success: true, data: overview });
  } catch (err) {
    return next(err);
  }
});
