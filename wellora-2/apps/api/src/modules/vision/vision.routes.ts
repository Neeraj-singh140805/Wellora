import {
  createPoseSessionSchema,
  type CreatePoseSessionInput,
  type PoseSessionDTO,
} from "@wellora/shared";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";

export const visionRouter = Router();

visionRouter.use(authenticate);

function serializePoseSession(session: {
  id: string;
  exerciseType: "SQUAT" | "PUSHUP" | "LUNGE";
  repsCount: number;
  goodFormReps: number;
  durationSeconds: number;
  feedbackSummary: string[];
  landmarkSummary: Prisma.JsonValue | null;
  createdAt: Date;
}): PoseSessionDTO {
  return {
    id: session.id,
    exerciseType: session.exerciseType,
    repsCount: session.repsCount,
    goodFormReps: session.goodFormReps,
    durationSeconds: session.durationSeconds,
    feedbackSummary: session.feedbackSummary,
    landmarkSummary: session.landmarkSummary as PoseSessionDTO["landmarkSummary"],
    createdAt: session.createdAt.toISOString(),
  };
}

visionRouter.get("/sessions", async (req, res, next) => {
  try {
    const sessions = await prisma.poseSession.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return res.json({
      success: true,
      data: { sessions: sessions.map(serializePoseSession) },
    });
  } catch (err) {
    return next(err);
  }
});

visionRouter.post(
  "/sessions",
  validateBody(createPoseSessionSchema),
  async (req, res, next) => {
    try {
      const input = req.body as CreatePoseSessionInput;

      if (input.goodFormReps > input.repsCount) {
        return next(
          AppError.badRequest("goodFormReps cannot exceed repsCount")
        );
      }

      const created = await prisma.poseSession.create({
        data: {
          userId: req.auth!.userId,
          exerciseType: input.exerciseType,
          repsCount: input.repsCount,
          goodFormReps: input.goodFormReps,
          durationSeconds: input.durationSeconds,
          feedbackSummary: input.feedbackSummary,
          landmarkSummary: (input.landmarkSummary ?? {
            videoStored: false,
          }) as Prisma.InputJsonValue,
        },
      });

      return res.status(201).json({
        success: true,
        data: { session: serializePoseSession(created) },
      });
    } catch (err) {
      return next(err);
    }
  }
);

visionRouter.delete("/sessions/:id", async (req, res, next) => {
  try {
    const existing = await prisma.poseSession.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!existing) return next(AppError.notFound("Pose session not found"));
    if (existing.userId !== req.auth!.userId) return next(AppError.forbidden());

    await prisma.poseSession.delete({ where: { id: existing.id } });
    return res.json({ success: true, data: { deletedId: existing.id } });
  } catch (err) {
    return next(err);
  }
});
