import type { GamificationOverviewDTO } from "@wellora/shared";
import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";

export const challengesRouter = Router();

challengesRouter.use(authenticate);

async function computeChallengeProgress(
  userId: string,
  metricType: string,
  startDate: Date,
  endDate: Date
): Promise<number> {
  if (metricType === "WORKOUT_SESSIONS") {
    return prisma.workoutSession.count({
      where: {
        userId,
        status: "COMPLETED",
        startedAt: { gte: startDate, lte: endDate },
      },
    });
  }
  if (metricType === "MEAL_LOGS") {
    return prisma.nutritionLog.count({
      where: {
        userId,
        createdAt: { gte: startDate, lte: endDate },
      },
    });
  }
  if (metricType === "POSE_REPS") {
    const agg = await prisma.poseSession.aggregate({
      where: {
        userId,
        createdAt: { gte: startDate, lte: endDate },
      },
      _sum: { repsCount: true },
    });
    return agg._sum.repsCount ?? 0;
  }
  if (metricType === "WATER_DAYS") {
    const waterRows = await prisma.waterLog.findMany({
      where: {
        userId,
        loggedAt: { gte: startDate, lte: endDate },
      },
      select: { loggedAt: true },
    });
    return new Set(waterRows.map((w) => w.loggedAt.toISOString().slice(0, 10))).size;
  }
  return 0;
}

async function syncEarnedAchievements(userId: string) {
  const [completedWorkouts, prCount, achievements] = await Promise.all([
    prisma.workoutSession.count({ where: { userId, status: "COMPLETED" } }),
    prisma.setLog.count({
      where: { isPersonalRecord: true, workoutSession: { userId, status: "COMPLETED" } },
    }),
    prisma.achievement.findMany(),
  ]);

  const byCode = new Map(achievements.map((a) => [a.code, a]));

  const unlockIfEligible = async (code: string, condition: boolean) => {
    const ach = byCode.get(code);
    if (!ach || !condition) return;
    const existing = await prisma.userAchievement.findUnique({
      where: {
        userId_achievementId: { userId, achievementId: ach.id },
      },
    });
    if (!existing) {
      await prisma.userAchievement.create({
        data: { userId, achievementId: ach.id },
      });
      await prisma.notification.create({
        data: {
          userId,
          title: `Achievement Unlocked: ${ach.title}`,
          message: ach.description,
          type: "ACHIEVEMENT",
        },
      });
    }
  };

  await unlockIfEligible("FIRST_WORKOUT", completedWorkouts >= 1);
  await unlockIfEligible("PR_BREAKER", prCount >= 1);
}

challengesRouter.get("/", async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    await syncEarnedAchievements(userId);

    const [
      challenges,
      userChallenges,
      achievements,
      userAchievements,
      completedSessions,
      prCount,
      leaderboardUsers,
    ] = await Promise.all([
      prisma.challenge.findMany({
        include: { _count: { select: { participants: true } } },
        orderBy: { startDate: "desc" },
      }),
      prisma.userChallenge.findMany({ where: { userId } }),
      prisma.achievement.findMany({ orderBy: { threshold: "asc" } }),
      prisma.userAchievement.findMany({ where: { userId } }),
      prisma.workoutSession.findMany({
        where: { userId, status: "COMPLETED" },
        select: { startedAt: true },
      }),
      prisma.setLog.count({
        where: { isPersonalRecord: true, workoutSession: { userId, status: "COMPLETED" } },
      }),
      prisma.user.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          _count: {
            select: {
              workoutSessions: { where: { status: "COMPLETED" } },
              userAchievements: true,
            },
          },
        },
        take: 25,
      }),
    ]);

    const ucMap = new Map(userChallenges.map((uc) => [uc.challengeId, uc]));
    const uaMap = new Map(userAchievements.map((ua) => [ua.achievementId, ua]));

    // Live-sync progress for joined challenges
    const challengeDTOs = await Promise.all(
      challenges.map(async (c) => {
        const joinedRow = ucMap.get(c.id);
        let progress = joinedRow?.progress ?? 0;
        let completedAt = joinedRow?.completedAt ?? null;

        if (joinedRow) {
          progress = await computeChallengeProgress(
            userId,
            c.metricType,
            c.startDate,
            c.endDate
          );
          const nowCompleted = progress >= c.targetValue && !completedAt;
          if (progress !== joinedRow.progress || nowCompleted) {
            const updated = await prisma.userChallenge.update({
              where: { id: joinedRow.id },
              data: {
                progress,
                completedAt:
                  progress >= c.targetValue
                    ? completedAt ?? new Date()
                    : null,
              },
            });
            completedAt = updated.completedAt;
            if (nowCompleted) {
              await prisma.notification.create({
                data: {
                  userId,
                  title: `Challenge Completed: ${c.title}`,
                  message: `Reached ${progress}/${c.targetValue} target.`,
                  type: "CHALLENGE",
                },
              });
            }
          }
        }

        return {
          id: c.id,
          slug: c.slug,
          title: c.title,
          description: c.description,
          metricType: c.metricType,
          targetValue: c.targetValue,
          startDate: c.startDate.toISOString(),
          endDate: c.endDate.toISOString(),
          status: c.status,
          participantsCount: c._count.participants,
          joined: Boolean(joinedRow),
          userProgress: progress,
          completedAt: completedAt ? completedAt.toISOString() : null,
        };
      })
    );

    // Current streak
    const daySet = new Set(
      completedSessions.map((s) => s.startedAt.toISOString().slice(0, 10))
    );
    const today = new Date();
    let streak = 0;
    for (let i = 0; i < 60; i++) {
      const k = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i)
      )
        .toISOString()
        .slice(0, 10);
      if (daySet.has(k)) {
        streak += 1;
      } else if (i === 0) {
        continue;
      } else {
        break;
      }
    }

    const leaderboard = leaderboardUsers
      .map((u) => ({
        id: u.id,
        displayName: u.name,
        completedSessions: u._count.workoutSessions,
        achievementsCount: u._count.userAchievements,
        isCurrentUser: u.id === userId,
      }))
      .sort(
        (a, b) =>
          b.completedSessions - a.completedSessions ||
          b.achievementsCount - a.achievementsCount
      )
      .slice(0, 10)
      .map((entry, idx) => ({
        rank: idx + 1,
        displayName: entry.displayName,
        completedSessions: entry.completedSessions,
        achievementsCount: entry.achievementsCount,
        isCurrentUser: entry.isCurrentUser,
      }));

    const payload: GamificationOverviewDTO = {
      currentStreakDays: streak,
      totalCompletedWorkouts: completedSessions.length,
      totalPersonalRecords: prCount,
      challenges: challengeDTOs,
      achievements: achievements.map((a) => {
        const unlockedRow = uaMap.get(a.id);
        return {
          id: a.id,
          code: a.code,
          title: a.title,
          description: a.description,
          badgeIcon: a.badgeIcon,
          threshold: a.threshold,
          unlocked: Boolean(unlockedRow),
          unlockedAt: unlockedRow ? unlockedRow.unlockedAt.toISOString() : null,
        };
      }),
      leaderboard,
    };

    return res.json({ success: true, data: payload });
  } catch (err) {
    return next(err);
  }
});

challengesRouter.post("/:id/join", async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const challenge = await prisma.challenge.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!challenge) return next(AppError.notFound("Challenge not found"));

    const progress = await computeChallengeProgress(
      userId,
      challenge.metricType,
      challenge.startDate,
      challenge.endDate
    );

    const joined = await prisma.userChallenge.upsert({
      where: {
        userId_challengeId: { userId, challengeId: challenge.id },
      },
      create: {
        userId,
        challengeId: challenge.id,
        progress,
        completedAt: progress >= challenge.targetValue ? new Date() : null,
      },
      update: { progress },
    });

    return res.status(201).json({
      success: true,
      data: {
        userChallengeId: joined.id,
        progress: joined.progress,
      },
    });
  } catch (err) {
    return next(err);
  }
});
