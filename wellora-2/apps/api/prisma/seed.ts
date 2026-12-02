import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";
import { SEED_EXERCISES } from "./seeds/exercises.js";
import { SEED_FOODS } from "./seeds/foods.js";

const prisma = new PrismaClient();

async function main() {
  // 1. Seed baseline achievements
  const achievements = [
    {
      code: "ONBOARDING_COMPLETE",
      title: "Blueprint Locked",
      description: "Completed your Wellora 2.0 fitness profile.",
      badgeIcon: "ShieldCheck",
      threshold: 1,
    },
    {
      code: "FIRST_WORKOUT",
      title: "Day One Athlete",
      description: "Completed your first logged workout session.",
      badgeIcon: "Dumbbell",
      threshold: 1,
    },
    {
      code: "STREAK_7_DAYS",
      title: "Seven-Day Discipline",
      description: "Logged training activity across 7 consecutive days.",
      badgeIcon: "Flame",
      threshold: 7,
    },
    {
      code: "PR_BREAKER",
      title: "Personal Record Setter",
      description: "Recorded a new personal best set in Workout Studio.",
      badgeIcon: "Trophy",
      threshold: 1,
    },
  ];

  for (const item of achievements) {
    await prisma.achievement.upsert({
      where: { code: item.code },
      update: item,
      create: item,
    });
  }

  // 2. Seed exercise catalog
  for (const exercise of SEED_EXERCISES) {
    await prisma.exercise.upsert({
      where: { slug: exercise.slug },
      update: exercise,
      create: exercise,
    });
  }

  // 3. Seed verified food catalog (IFCT + USDA staples)
  for (const food of SEED_FOODS) {
    await prisma.food.upsert({
      where: { slug: food.slug },
      update: food,
      create: food,
    });
  }

  // 4. Seed active weekly challenges
  const now = new Date();
  const weekLater = new Date(now.getTime() + 7 * 86400000);
  const twoWeeksLater = new Date(now.getTime() + 14 * 86400000);

  const challenges = [
    {
      slug: "weekly-consistency-3x",
      title: "Weekly Consistency 3x",
      description: "Complete 3 logged workout sessions within the challenge window.",
      metricType: "WORKOUT_SESSIONS",
      targetValue: 3,
      startDate: now,
      endDate: weekLater,
      status: "ACTIVE" as const,
    },
    {
      slug: "nutrition-tracker-5-meals",
      title: "Mindful Fueling (5 Meals)",
      description: "Log 5 verified or confirmed meals to build nutritional awareness.",
      metricType: "MEAL_LOGS",
      targetValue: 5,
      startDate: now,
      endDate: twoWeeksLater,
      status: "ACTIVE" as const,
    },
    {
      slug: "cv-form-25-reps",
      title: "Precision Form (25 Pose Reps)",
      description: "Complete 25 reps tracked through MediaPipe Form Analysis.",
      metricType: "POSE_REPS",
      targetValue: 25,
      startDate: now,
      endDate: twoWeeksLater,
      status: "ACTIVE" as const,
    },
  ];

  for (const ch of challenges) {
    await prisma.challenge.upsert({
      where: { slug: ch.slug },
      update: {
        title: ch.title,
        description: ch.description,
        metricType: ch.metricType,
        targetValue: ch.targetValue,
      },
      create: ch,
    });
  }

  // 5. Optional seeded admin user for local administration verification
  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@wellora.fit";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "WelloraAdmin1!";
  const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      name: "Wellora Admin",
      passwordHash,
      role: "ADMIN",
      onboardingCompleted: false,
    },
  });

  console.log(
    `Seed completed: ${achievements.length} achievements, ${SEED_EXERCISES.length} exercises, ${SEED_FOODS.length} foods, ${challenges.length} challenges, and admin account ready.`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
