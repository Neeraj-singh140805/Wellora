import type { ExperienceLevel } from "@prisma/client";
import type { ExerciseDTO } from "@wellora/shared";
import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";

export const exercisesRouter = Router();

exercisesRouter.use(authenticate);

export function serializeExercise(ex: {
  id: string;
  slug: string;
  name: string;
  category: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  difficulty: ExperienceLevel;
  instructions: string[];
  cues: string[];
  videoUrl: string | null;
  thumbnailUrl: string | null;
}): ExerciseDTO {
  return {
    id: ex.id,
    slug: ex.slug,
    name: ex.name,
    category: ex.category,
    primaryMuscle: ex.primaryMuscle,
    secondaryMuscles: ex.secondaryMuscles,
    equipment: ex.equipment,
    difficulty: ex.difficulty,
    instructions: ex.instructions,
    cues: ex.cues,
    videoUrl: ex.videoUrl,
    thumbnailUrl: ex.thumbnailUrl,
  };
}

exercisesRouter.get("/", async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const category =
      typeof req.query.category === "string" ? req.query.category.trim() : "";
    const equipment =
      typeof req.query.equipment === "string" ? req.query.equipment.trim() : "";
    const primaryMuscle =
      typeof req.query.primaryMuscle === "string"
        ? req.query.primaryMuscle.trim()
        : "";
    const difficulty =
      typeof req.query.difficulty === "string"
        ? req.query.difficulty.trim()
        : "";

    const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(String(req.query.limit ?? "50"), 10) || 50)
    );

    const where = {
      isActive: true,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { primaryMuscle: { contains: search, mode: "insensitive" as const } },
              { category: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(category ? { category } : {}),
      ...(equipment ? { equipment } : {}),
      ...(primaryMuscle
        ? { primaryMuscle: { equals: primaryMuscle, mode: "insensitive" as const } }
        : {}),
      ...(difficulty && ["BEGINNER", "INTERMEDIATE", "ADVANCED"].includes(difficulty)
        ? { difficulty: difficulty as ExperienceLevel }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.exercise.count({ where }),
      prisma.exercise.findMany({
        where,
        orderBy: [{ category: "asc" }, { name: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return res.json({
      success: true,
      data: {
        exercises: items.map(serializeExercise),
      },
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
});

exercisesRouter.get("/:id", async (req, res, next) => {
  try {
    const exercise = await prisma.exercise.findUnique({
      where: { id: req.params.id },
    });

    if (!exercise || !exercise.isActive) {
      return next(AppError.notFound("Exercise not found"));
    }

    const substitutions = await prisma.exercise.findMany({
      where: {
        isActive: true,
        id: { not: exercise.id },
        OR: [
          { primaryMuscle: exercise.primaryMuscle },
          { category: exercise.category },
        ],
      },
      orderBy: [{ primaryMuscle: "asc" }, { difficulty: "asc" }],
      take: 6,
    });

    return res.json({
      success: true,
      data: {
        exercise: serializeExercise(exercise),
        substitutions: substitutions.map(serializeExercise),
      },
    });
  } catch (err) {
    return next(err);
  }
});
