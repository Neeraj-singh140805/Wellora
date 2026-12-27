import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { allowedOrigins, env } from "./config/env.js";
import { AppError } from "./lib/errors.js";
import { logger } from "./lib/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { aiRouter } from "./modules/ai/ai.routes.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { challengesRouter } from "./modules/challenges/challenges.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { docsRouter } from "./modules/docs/docs.routes.js";
import { exercisesRouter } from "./modules/exercises/exercises.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { nutritionRouter } from "./modules/nutrition/nutrition.routes.js";
import { onboardingRouter } from "./modules/onboarding/onboarding.routes.js";
import { recoveryRouter } from "./modules/recovery/recovery.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { visionRouter } from "./modules/vision/vision.routes.js";
import { workoutsRouter } from "./modules/workouts/workouts.routes.js";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(compression());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/+$/, "");
        if (allowedOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  if (env.NODE_ENV !== "test") {
    app.use(pinoHttp({ logger }));
  }

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
  });

  app.get("/", (_req, res) => {
    res.json({
      success: true,
      data: {
        service: "wellora-2-api",
        status: "ok",
        health: "/api/v1/health",
      },
    });
  });

  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1", apiLimiter);
  app.use("/api/v1/docs", docsRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/users", usersRouter);
  app.use("/api/v1/onboarding", onboardingRouter);
  app.use("/api/v1/dashboard", dashboardRouter);
  app.use("/api/v1/exercises", exercisesRouter);
  app.use("/api/v1/workouts", workoutsRouter);
  app.use("/api/v1/nutrition", nutritionRouter);
  app.use("/api/v1/recovery", recoveryRouter);
  app.use("/api/v1/ai", aiRouter);
  app.use("/api/v1/vision", visionRouter);
  app.use("/api/v1/analytics", analyticsRouter);
  app.use("/api/v1/challenges", challengesRouter);
  app.use("/api/v1/notifications", notificationsRouter);
  app.use("/api/v1/admin", adminRouter);

  app.use((_req, _res, next) => {
    next(AppError.notFound("API route not found"));
  });

  app.use(errorHandler);

  return app;
}
