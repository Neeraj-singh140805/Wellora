import { Router } from "express";
import type {
  DashboardSummaryDTO,
  ExperienceLevel,
  FitnessGoal,
} from "@wellora/shared";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);

function startOfDayUtc(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function formatDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

dashboardRouter.get("/summary", async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const now = new Date();
    const todayStart = startOfDayUtc(now);
    const tomorrowStart = new Date(todayStart.getTime() + 86400000);
    const weekAgoStart = new Date(todayStart.getTime() - 6 * 86400000);

    const [
      user,
      activePlan,
      weekSessions,
      completedTotals,
      recentWorkouts,
      todaysNutritionLogs,
      todaysWaterLogs,
      recentRecoveryLogs,
      storedRecommendations,
      unreadNotifications,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: { fitnessProfile: true },
      }),
      prisma.workoutPlan.findFirst({
        where: { userId, isActive: true },
        include: {
          days: {
            orderBy: { dayNumber: "asc" },
            include: { _count: { select: { plannedExercises: true } } },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.workoutSession.findMany({
        where: {
          userId,
          status: "COMPLETED",
          startedAt: { gte: weekAgoStart, lt: tomorrowStart },
        },
        orderBy: { startedAt: "desc" },
      }),
      prisma.workoutSession.aggregate({
        where: { userId, status: "COMPLETED" },
        _count: { id: true },
        _sum: { caloriesBurned: true },
      }),
      prisma.workoutSession.findMany({
        where: { userId },
        orderBy: { startedAt: "desc" },
        take: 5,
      }),
      prisma.nutritionLog.findMany({
        where: {
          userId,
          logDate: todayStart,
        },
        include: { items: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.waterLog.aggregate({
        where: {
          userId,
          loggedAt: { gte: todayStart, lt: tomorrowStart },
        },
        _sum: { amountMl: true },
      }),
      prisma.recoveryLog.findMany({
        where: { userId },
        orderBy: { logDate: "desc" },
        take: 3,
      }),
      prisma.aIRecommendation.findMany({
        where: { userId, isDismissed: false },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    if (!user) {
      return next(AppError.notFound("User account not found"));
    }

    const profile = user.fitnessProfile;
    const weeklyTargetSessions = profile?.workoutFrequencyPerWeek ?? 3;

    // Build 7-day real activity map
    const dayBuckets = new Map<string, { label: string; sessionsCount: number; minutes: number }>();
    const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(todayStart.getTime() - i * 86400000);
      dayBuckets.set(formatDayKey(d), {
        label: dayLabels[d.getUTCDay()] ?? "",
        sessionsCount: 0,
        minutes: 0,
      });
    }

    let totalMinutesThisWeek = 0;
    for (const session of weekSessions) {
      const key = formatDayKey(session.startedAt);
      const bucket = dayBuckets.get(key);
      const mins = session.durationMinutes ?? 0;
      totalMinutesThisWeek += mins;
      if (bucket) {
        bucket.sessionsCount += 1;
        bucket.minutes += mins;
      }
    }

    // Calculate consecutive active days streak ending today or yesterday
    let currentStreakDays = 0;
    const completedDayKeys = new Set(weekSessions.map((s) => formatDayKey(s.startedAt)));
    for (let i = 0; i < 7; i++) {
      const key = formatDayKey(new Date(todayStart.getTime() - i * 86400000));
      if (completedDayKeys.has(key)) {
        currentStreakDays += 1;
      } else if (i === 0) {
        continue; // Streak remains valid if today isn't logged yet
      } else {
        break;
      }
    }

    // Nutrition sums from historical snapshots
    let caloriesConsumed = 0;
    let proteinG = 0;
    let carbsG = 0;
    let fatG = 0;
    for (const log of todaysNutritionLogs) {
      for (const item of log.items) {
        caloriesConsumed += item.caloriesSnapshot;
        proteinG += item.proteinSnapshotG;
        carbsG += item.carbsSnapshotG;
        fatG += item.fatSnapshotG;
      }
    }

    // Determine today's planned workout if user has an active plan
    const nonRestDays = activePlan?.days.filter((d) => !d.isRestDay) ?? [];
    const scheduledDay = nonRestDays[0] ?? null;
    const completedToday = weekSessions.some(
      (s) => formatDayKey(s.startedAt) === formatDayKey(todayStart)
    );

    const recentActivity: DashboardSummaryDTO["recentActivity"] = [
      ...recentWorkouts.map((w) => ({
        id: w.id,
        type: "WORKOUT" as const,
        title: w.title,
        subtitle: `${w.status === "COMPLETED" ? "Completed" : "In Progress"}${w.durationMinutes ? ` • ${w.durationMinutes} min` : ""}`,
        timestamp: w.startedAt.toISOString(),
      })),
      ...todaysNutritionLogs.slice(0, 3).map((n) => ({
        id: n.id,
        type: "NUTRITION" as const,
        title: `${n.mealType.charAt(0) + n.mealType.slice(1).toLowerCase()} Logged`,
        subtitle: `${n.items.length} item${n.items.length === 1 ? "" : "s"}`,
        timestamp: n.createdAt.toISOString(),
      })),
      ...recentRecoveryLogs.slice(0, 2).map((r) => ({
        id: r.id,
        type: "RECOVERY" as const,
        title: "Recovery Check-in",
        subtitle: r.sleepHours ? `${r.sleepHours}h sleep logged` : "Daily readiness check-in",
        timestamp: r.createdAt.toISOString(),
      })),
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 6);

    // Real AI stored recommendations; if none yet and user completed onboarding, provide transparent profile baseline note
    const recommendations: DashboardSummaryDTO["recommendations"] =
      storedRecommendations.length > 0
        ? storedRecommendations.map((r) => ({
            id: r.id,
            title: r.title,
            summary: r.summary,
            category: r.category,
            source: "AI_STORED" as const,
            createdAt: r.createdAt.toISOString(),
          }))
        : profile
          ? [
              {
                id: "profile-baseline-1",
                title: `${profile.workoutFrequencyPerWeek}x/Week ${profile.workoutLocation.toLowerCase()} Split Ready`,
                summary: `Your targets are calibrated at ${profile.dailyCalorieTarget} kcal, ${profile.dailyProteinTargetG}g protein, and ${profile.dailyWaterTargetMl}ml hydration for ${profile.workoutDurationMinutes}-minute sessions.`,
                category: "PROFILE_BASELINE",
                source: "PROFILE_BASELINE" as const,
                createdAt: profile.updatedAt.toISOString(),
              },
            ]
          : [];

    const summary: DashboardSummaryDTO = {
      user: {
        id: user.id,
        name: user.name,
        onboardingCompleted: user.onboardingCompleted,
        experienceLevel: (profile?.experienceLevel as ExperienceLevel) ?? null,
        fitnessGoals: (profile?.fitnessGoals as FitnessGoal[]) ?? [],
        workoutFrequencyPerWeek: profile?.workoutFrequencyPerWeek ?? null,
      },
      todaysWorkout: {
        hasActivePlan: Boolean(activePlan),
        planId: activePlan?.id ?? null,
        planName: activePlan?.title ?? null,
        dayId: scheduledDay?.id ?? null,
        dayTitle: scheduledDay?.title ?? null,
        estimatedMinutes: scheduledDay?.estimatedMinutes ?? profile?.workoutDurationMinutes ?? null,
        plannedExercisesCount: scheduledDay?._count.plannedExercises ?? 0,
        status: !activePlan ? "NO_PLAN" : completedToday ? "COMPLETED" : "SCHEDULED",
      },
      weeklyActivity: {
        sessionsCompletedThisWeek: weekSessions.length,
        weeklyTargetSessions,
        completionRatePercent: Math.min(
          100,
          Math.round((weekSessions.length / Math.max(1, weeklyTargetSessions)) * 100)
        ),
        totalMinutesThisWeek,
        currentStreakDays,
        days: Array.from(dayBuckets.entries()).map(([date, bucket]) => ({
          date,
          ...bucket,
        })),
      },
      nutritionSummary: {
        caloriesConsumed: Math.round(caloriesConsumed),
        caloriesTarget: profile?.dailyCalorieTarget ?? 2100,
        proteinG: Math.round(proteinG),
        proteinTargetG: profile?.dailyProteinTargetG ?? 140,
        carbsG: Math.round(carbsG),
        carbsTargetG: profile?.dailyCarbsTargetG ?? 220,
        fatG: Math.round(fatG),
        fatTargetG: profile?.dailyFatTargetG ?? 70,
        mealsLoggedToday: todaysNutritionLogs.length,
      },
      waterIntake: {
        consumedMl: todaysWaterLogs._sum.amountMl ?? 0,
        targetMl: profile?.dailyWaterTargetMl ?? 2500,
      },
      recentActivity,
      recommendations,
      progressOverview: {
        totalCompletedWorkouts: completedTotals._count.id,
        totalCaloriesBurned: completedTotals._sum.caloriesBurned ?? 0,
        latestWeightKg: profile?.weightKg ?? null,
        targetWeightKg: profile?.targetWeightKg ?? null,
        unreadNotifications,
      },
    };

    return res.json({ success: true, data: summary });
  } catch (err) {
    return next(err);
  }
});
