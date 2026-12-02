import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();

describe("Wellora 2.0 Phase 1 & Phase 2 API", () => {
  const testEmail = `phase2-test-${Date.now()}@wellora.fit`;
  const testPassword = "StrongPassword1";
  let authCookie = "";
  let firstExerciseId = "";
  let replacementExerciseId = "";
  let createdPlanId = "";
  let plannedExerciseId = "";
  let sessionId = "";
  let indianFoodId = "";

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: testEmail } });
    await prisma.$disconnect();
  });

  it("GET /api/v1/health returns ok and connected database", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe("connected");
  });

  it("GET /api/v1/docs returns OpenAPI 3.0.3 spec", async () => {
    const res = await request(app).get("/api/v1/docs");
    expect(res.status).toBe(200);
    expect(res.body.data.openapi).toBe("3.0.3");
  });

  it("rejects unauthenticated access to protected endpoints", async () => {
    const res = await request(app).get("/api/v1/dashboard/summary");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("registers a user with httpOnly cookie and omits passwordHash", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      name: "Phase Two Athlete",
      email: testEmail,
      password: testPassword,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const cookies = res.headers["set-cookie"] as unknown as string[] | undefined;
    expect(cookies).toBeDefined();
    authCookie = cookies![0].split(";")[0];
  });

  it("saves onboarding preferences and creates FitnessProfile", async () => {
    const res = await request(app)
      .put("/api/v1/onboarding")
      .set("Cookie", authCookie)
      .send({
        fitnessGoals: ["STRENGTH", "ENDURANCE"],
        experienceLevel: "INTERMEDIATE",
        workoutFrequencyPerWeek: 4,
        workoutDurationMinutes: 45,
        availableEquipment: ["DUMBBELLS", "BODYWEIGHT"],
        workoutLocation: "HOME",
        dietaryPreferences: ["INDIAN_HOME_STYLE", "HIGH_PROTEIN"],
        age: null,
        heightCm: null,
        weightKg: null,
        targetWeightKg: null,
        exerciseLimitations: [],
        limitationNotes: null,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.user.onboardingCompleted).toBe(true);
  });

  it("fetches seeded exercise library and substitution options", async () => {
    const listRes = await request(app)
      .get("/api/v1/exercises?search=Squat")
      .set("Cookie", authCookie);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.exercises.length).toBeGreaterThan(0);
    firstExerciseId = listRes.body.data.exercises[0].id;

    const detailRes = await request(app)
      .get(`/api/v1/exercises/${firstExerciseId}`)
      .set("Cookie", authCookie);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.substitutions.length).toBeGreaterThan(0);
    replacementExerciseId = detailRes.body.data.substitutions[0].id;
  });

  it("generates starter workout plan, swaps an exercise, logs sets with PR detection, and completes session", async () => {
    const planRes = await request(app)
      .post("/api/v1/workouts/plans/starter")
      .set("Cookie", authCookie);

    expect(planRes.status).toBe(201);
    createdPlanId = planRes.body.data.plan.id;
    const firstDay = planRes.body.data.plan.days[0];
    plannedExerciseId = firstDay.plannedExercises[0].id;

    const subRes = await request(app)
      .patch(`/api/v1/workouts/planned-exercises/${plannedExerciseId}/substitute`)
      .set("Cookie", authCookie)
      .send({ newExerciseId: replacementExerciseId });

    expect(subRes.status).toBe(200);
    expect(subRes.body.data.plannedExercise.exerciseId).toBe(replacementExerciseId);

    const startRes = await request(app)
      .post("/api/v1/workouts/sessions")
      .set("Cookie", authCookie)
      .send({
        title: firstDay.title,
        workoutPlanId: createdPlanId,
        workoutDayId: firstDay.id,
      });

    expect(startRes.status).toBe(201);
    sessionId = startRes.body.data.session.id;

    const setRes = await request(app)
      .post(`/api/v1/workouts/sessions/${sessionId}/sets`)
      .set("Cookie", authCookie)
      .send({
        exerciseId: replacementExerciseId,
        setNumber: 1,
        repsCompleted: 10,
        weightKg: 40,
        rpe: 8,
      });

    expect(setRes.status).toBe(201);
    expect(setRes.body.data.setLog.isPersonalRecord).toBe(true);

    const completeRes = await request(app)
      .patch(`/api/v1/workouts/sessions/${sessionId}/complete`)
      .set("Cookie", authCookie)
      .send({ status: "COMPLETED", durationMinutes: 35 });

    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.session.status).toBe("COMPLETED");

    const recordsRes = await request(app)
      .get("/api/v1/workouts/records")
      .set("Cookie", authCookie);

    expect(recordsRes.status).toBe(200);
    expect(recordsRes.body.data.records.length).toBeGreaterThan(0);
    expect(recordsRes.body.data.records[0].maxWeightKg).toBe(40);
  });

  it("searches Indian foods, logs confirmed meals & water, and updates nutrition overview", async () => {
    const foodsRes = await request(app)
      .get("/api/v1/nutrition/foods?search=Dal&isIndian=true")
      .set("Cookie", authCookie);

    expect(foodsRes.status).toBe(200);
    expect(foodsRes.body.data.foods.length).toBeGreaterThan(0);
    indianFoodId = foodsRes.body.data.foods[0].id;

    const today = new Date().toISOString().slice(0, 10);

    // Reject unconfirmed estimated item
    const unconfirmedRes = await request(app)
      .post("/api/v1/nutrition/logs")
      .set("Cookie", authCookie)
      .send({
        logDate: today,
        mealType: "LUNCH",
        items: [
          {
            customFoodName: "Estimated Home Thali",
            quantity: 1,
            portionLabel: "1 plate",
            isEstimated: true,
            confirmedByUser: false,
            calories: 450,
            proteinG: 16,
            carbsG: 62,
            fatG: 14,
          },
        ],
      });
    expect(unconfirmedRes.status).toBe(400);

    // Save verified DB food item
    const mealRes = await request(app)
      .post("/api/v1/nutrition/logs")
      .set("Cookie", authCookie)
      .send({
        logDate: today,
        mealType: "LUNCH",
        items: [
          {
            foodId: indianFoodId,
            quantity: 1.5,
            portionLabel: "1.5 katori",
            isEstimated: false,
            confirmedByUser: true,
          },
        ],
      });

    expect(mealRes.status).toBe(201);

    const waterRes = await request(app)
      .post("/api/v1/nutrition/water")
      .set("Cookie", authCookie)
      .send({ amountMl: 500 });
    expect(waterRes.status).toBe(201);

    const overviewRes = await request(app)
      .get(`/api/v1/nutrition/overview?date=${today}`)
      .set("Cookie", authCookie);

    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.totals.calories).toBeGreaterThan(0);
    expect(overviewRes.body.data.waterConsumedMl).toBe(500);
    expect(overviewRes.body.data.suggestions.length).toBeGreaterThan(0);
  });

  it("logs recovery check-in and reflects all real Phase 2 data in dashboard summary", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const putRecRes = await request(app)
      .put("/api/v1/recovery")
      .set("Cookie", authCookie)
      .send({
        logDate: today,
        sleepHours: 7.5,
        sleepQuality: 4,
        energyLevel: "HIGH",
        sorenessScore: 4,
        stressScore: 3,
      });

    expect(putRecRes.status).toBe(200);

    const recRes = await request(app)
      .get("/api/v1/recovery")
      .set("Cookie", authCookie);

    expect(recRes.status).toBe(200);
    expect(recRes.body.data.logs.length).toBe(1);
    expect(recRes.body.data.restDaySuggestion.disclaimer).toContain("not medical");

    const dashRes = await request(app)
      .get("/api/v1/dashboard/summary")
      .set("Cookie", authCookie);

    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.weeklyActivity.sessionsCompletedThisWeek).toBe(1);
    expect(dashRes.body.data.nutritionSummary.caloriesConsumed).toBeGreaterThan(0);
    expect(dashRes.body.data.waterIntake.consumedMl).toBe(500);
    expect(dashRes.body.data.recentActivity.length).toBeGreaterThanOrEqual(3);
  });

  it("integrates with FastAPI AI service for Coach chat, AI workout plan, nutrition interpret, and recommendations", async () => {
    const chatRes = await request(app)
      .post("/api/v1/ai/chat")
      .set("Cookie", authCookie)
      .send({ message: "How much protein and calories do I have left today?" });

    expect(chatRes.status).toBe(200);
    expect(chatRes.body.data.intent).toBe("NUTRITION_GUIDANCE");
    expect(chatRes.body.data.sessionId).toBeDefined();

    const sessionsRes = await request(app)
      .get("/api/v1/ai/sessions")
      .set("Cookie", authCookie);
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.data.sessions.length).toBeGreaterThanOrEqual(1);

    const aiPlanRes = await request(app)
      .post("/api/v1/ai/workout-plan")
      .set("Cookie", authCookie)
      .send({ daysPerWeek: 3, savePlan: true });
    expect(aiPlanRes.status).toBe(201);
    expect(aiPlanRes.body.data.savedPlanId).toBeTruthy();

    const interpRes = await request(app)
      .post("/api/v1/ai/nutrition/interpret")
      .set("Cookie", authCookie)
      .send({ description: "2 rotis, 1 dal, and 1 curd" });
    expect(interpRes.status).toBe(200);
    expect(interpRes.body.data.items.length).toBe(3);

    const recsRes = await request(app)
      .post("/api/v1/ai/recommendations/refresh")
      .set("Cookie", authCookie);
    expect(recsRes.status).toBe(200);
    expect(recsRes.body.data.recommendations.length).toBeGreaterThanOrEqual(2);
  });

  it("persists and retrieves local CV pose form analysis sessions without storing video", async () => {
    const createRes = await request(app)
      .post("/api/v1/vision/sessions")
      .set("Cookie", authCookie)
      .send({
        exerciseType: "SQUAT",
        repsCount: 12,
        goodFormReps: 10,
        durationSeconds: 75,
        feedbackSummary: ["Completed 12 rep(s) with 10 meeting target checks."],
        landmarkSummary: {
          minPrimaryAngleDeg: 88.4,
          avgPrimaryAngleDeg: 132.1,
          dominantSide: "LEFT",
          videoStored: false,
        },
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.session.repsCount).toBe(12);
    expect(createRes.body.data.session.landmarkSummary.videoStored).toBe(false);

    const listRes = await request(app)
      .get("/api/v1/vision/sessions")
      .set("Cookie", authCookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.sessions.length).toBe(1);
  });

  it("computes real analytics, challenges/achievements, notifications, and enforces admin RBAC", async () => {
    const analyticsRes = await request(app)
      .get("/api/v1/analytics/overview?days=30")
      .set("Cookie", authCookie);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.consistency.completedSessionsInRange).toBe(1);
    expect(analyticsRes.body.data.consistency.totalVolumeKg).toBe(400);
    expect(analyticsRes.body.data.strengthProgression.length).toBe(1);
    expect(analyticsRes.body.data.nutritionHistory.length).toBe(1);

    const chRes = await request(app)
      .get("/api/v1/challenges")
      .set("Cookie", authCookie);
    expect(chRes.status).toBe(200);
    expect(chRes.body.data.challenges.length).toBeGreaterThanOrEqual(3);
    const unlockedCodes = chRes.body.data.achievements
      .filter((a: { unlocked: boolean }) => a.unlocked)
      .map((a: { code: string }) => a.code);
    expect(unlockedCodes).toContain("FIRST_WORKOUT");

    const joinRes = await request(app)
      .post(`/api/v1/challenges/${chRes.body.data.challenges[0].id}/join`)
      .set("Cookie", authCookie);
    expect(joinRes.status).toBe(201);

    const notifRes = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", authCookie);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.notifications.length).toBeGreaterThanOrEqual(1);

    // Non-admin user must be denied admin endpoints
    const forbiddenRes = await request(app)
      .get("/api/v1/admin/overview")
      .set("Cookie", authCookie);
    expect(forbiddenRes.status).toBe(403);

    // Seeded admin login succeeds
    const adminLogin = await request(app).post("/api/v1/auth/login").send({
      email: process.env.SEED_ADMIN_EMAIL || "admin@wellora.fit",
      password: process.env.SEED_ADMIN_PASSWORD || "WelloraAdmin1!",
    });
    expect(adminLogin.status).toBe(200);
    const adminCookie = (adminLogin.headers["set-cookie"] as unknown as string[])[0].split(";")[0];

    const adminOverview = await request(app)
      .get("/api/v1/admin/overview")
      .set("Cookie", adminCookie);
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.data.totals.users).toBeGreaterThanOrEqual(2);
    expect(adminOverview.body.data.aiUsage.totalMessages).toBeGreaterThanOrEqual(1);
  });
});
