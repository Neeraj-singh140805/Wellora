import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();

describe("Wellora 2.0 Security & Ownership Validation", () => {
  const ts = Date.now();
  const userAEmail = `sec-user-a-${ts}@wellora.fit`;
  const userBEmail = `sec-user-b-${ts}@wellora.fit`;
  const password = "StrongPassword1";

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: [userAEmail, userBEmail] } },
    });
    await prisma.$disconnect();
  });

  it("enforces Helmet security headers and prevents cross-user IDOR across modules", async () => {
    const regA = await request(app).post("/api/v1/auth/register").send({
      name: "User A",
      email: userAEmail,
      password,
    });
    const regB = await request(app).post("/api/v1/auth/register").send({
      name: "User B",
      email: userBEmail,
      password,
    });

    expect(regA.headers["x-content-type-options"]).toBe("nosniff");
    expect(regA.headers["x-frame-options"]).toBeDefined();

    const cookieA = (regA.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
    const cookieB = (regB.headers["set-cookie"] as unknown as string[])[0].split(";")[0];

    // User A creates a workout plan, session, water log, and pose session
    const planA = await request(app)
      .post("/api/v1/workouts/plans/starter")
      .set("Cookie", cookieA);
    expect(planA.status).toBe(201);
    const planId = planA.body.data.plan.id;

    const waterA = await request(app)
      .post("/api/v1/nutrition/water")
      .set("Cookie", cookieA)
      .send({ amountMl: 350 });
    expect(waterA.status).toBe(201);
    const waterId = waterA.body.data.waterLog.id;

    const poseA = await request(app)
      .post("/api/v1/vision/sessions")
      .set("Cookie", cookieA)
      .send({
        exerciseType: "PUSHUP",
        repsCount: 10,
        goodFormReps: 9,
        durationSeconds: 40,
        feedbackSummary: ["Strong push-up rep!"],
      });
    expect(poseA.status).toBe(201);
    const poseId = poseA.body.data.session.id;

    // User B attempts to mutate/delete User A's resources -> MUST receive 403 Forbidden
    const delPlanB = await request(app)
      .delete(`/api/v1/workouts/plans/${planId}`)
      .set("Cookie", cookieB);
    expect(delPlanB.status).toBe(403);

    const delWaterB = await request(app)
      .delete(`/api/v1/nutrition/water/${waterId}`)
      .set("Cookie", cookieB);
    expect(delWaterB.status).toBe(403);

    const delPoseB = await request(app)
      .delete(`/api/v1/vision/sessions/${poseId}`)
      .set("Cookie", cookieB);
    expect(delPoseB.status).toBe(403);

    // Neither User A nor User B can access Admin endpoints
    const adminCheck = await request(app)
      .get("/api/v1/admin/users")
      .set("Cookie", cookieA);
    expect(adminCheck.status).toBe(403);
  });
});
