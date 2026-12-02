import { z } from "zod";

export const POSE_EXERCISE_TYPES = ["SQUAT", "PUSHUP", "LUNGE"] as const;
export type PoseExerciseType = (typeof POSE_EXERCISE_TYPES)[number];

export const POSE_EXERCISE_LABELS: Record<PoseExerciseType, string> = {
  SQUAT: "Bodyweight Squat",
  PUSHUP: "Push-Up",
  LUNGE: "Forward Lunge",
};

export const createPoseSessionSchema = z.object({
  exerciseType: z.enum(POSE_EXERCISE_TYPES),
  repsCount: z.number().int().min(0).max(500),
  goodFormReps: z.number().int().min(0).max(500),
  durationSeconds: z.number().int().min(1).max(7200),
  feedbackSummary: z.array(z.string().trim().max(240)).max(20).default([]),
  landmarkSummary: z
    .object({
      minPrimaryAngleDeg: z.number().min(0).max(180).nullable().optional(),
      avgPrimaryAngleDeg: z.number().min(0).max(180).nullable().optional(),
      dominantSide: z.enum(["LEFT", "RIGHT"]).optional(),
      videoStored: z.literal(false).default(false),
    })
    .nullable()
    .optional(),
});

export type CreatePoseSessionInput = z.infer<typeof createPoseSessionSchema>;
