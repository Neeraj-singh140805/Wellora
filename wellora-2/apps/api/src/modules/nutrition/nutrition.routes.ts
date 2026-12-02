import {
  createNutritionLogSchema,
  createWaterLogSchema,
  type CreateNutritionLogInput,
  type CreateWaterLogInput,
  type FoodDTO,
  type MealSuggestionDTO,
  type NutritionDailyOverviewDTO,
} from "@wellora/shared";
import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";

export const nutritionRouter = Router();

nutritionRouter.use(authenticate);

function parseDateOnly(dateStr?: string): Date {
  const clean = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
    ? dateStr
    : new Date().toISOString().slice(0, 10);
  return new Date(`${clean}T00:00:00.000Z`);
}

function serializeFood(food: {
  id: string;
  name: string;
  slug: string;
  cuisine: string;
  category: string;
  servingLabel: string;
  servingGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  isIndian: boolean;
  isVerified: boolean;
  source: string;
}): FoodDTO {
  return {
    id: food.id,
    name: food.name,
    slug: food.slug,
    cuisine: food.cuisine,
    category: food.category,
    servingLabel: food.servingLabel,
    servingGrams: food.servingGrams,
    calories: food.calories,
    proteinG: food.proteinG,
    carbsG: food.carbsG,
    fatG: food.fatG,
    fiberG: food.fiberG,
    isIndian: food.isIndian,
    isVerified: food.isVerified,
    source: food.source,
  };
}

nutritionRouter.get("/foods", async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const category =
      typeof req.query.category === "string" ? req.query.category.trim() : "";
    const isIndianParam = req.query.isIndian;
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(String(req.query.limit ?? "50"), 10) || 50)
    );

    const where = {
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { category: { contains: search, mode: "insensitive" as const } },
              { cuisine: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(category ? { category } : {}),
      ...(isIndianParam === "true" ? { isIndian: true } : {}),
    };

    const foods = await prisma.food.findMany({
      where,
      orderBy: [{ isIndian: "desc" }, { name: "asc" }],
      take: limit,
    });

    return res.json({
      success: true,
      data: { foods: foods.map(serializeFood) },
    });
  } catch (err) {
    return next(err);
  }
});

nutritionRouter.get("/overview", async (req, res, next) => {
  try {
    const userId = req.auth!.userId;
    const dateParam = typeof req.query.date === "string" ? req.query.date : undefined;
    const dayStart = parseDateOnly(dateParam);
    const dayEnd = new Date(dayStart.getTime() + 86400000);
    const dateKey = dayStart.toISOString().slice(0, 10);

    const [profile, logs, waterLogs, allFoods] = await Promise.all([
      prisma.fitnessProfile.findUnique({ where: { userId } }),
      prisma.nutritionLog.findMany({
        where: { userId, logDate: dayStart },
        include: { items: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.waterLog.findMany({
        where: {
          userId,
          loggedAt: { gte: dayStart, lt: dayEnd },
        },
        orderBy: { loggedAt: "desc" },
      }),
      prisma.food.findMany({ orderBy: { proteinG: "desc" } }),
    ]);

    let calories = 0;
    let proteinG = 0;
    let carbsG = 0;
    let fatG = 0;

    for (const log of logs) {
      for (const item of log.items) {
        calories += item.caloriesSnapshot;
        proteinG += item.proteinSnapshotG;
        carbsG += item.carbsSnapshotG;
        fatG += item.fatSnapshotG;
      }
    }

    const targets = {
      calories: profile?.dailyCalorieTarget ?? 2100,
      proteinG: profile?.dailyProteinTargetG ?? 140,
      carbsG: profile?.dailyCarbsTargetG ?? 220,
      fatG: profile?.dailyFatTargetG ?? 70,
      waterMl: profile?.dailyWaterTargetMl ?? 2500,
    };

    const waterConsumedMl = waterLogs.reduce((sum, w) => sum + w.amountMl, 0);

    // Deterministic meal suggestions using verified DB foods & user dietary preferences
    const prefs = profile?.dietaryPreferences ?? [];
    const isVeg = prefs.includes("VEGETARIAN") || prefs.includes("VEGAN");
    const isVegan = prefs.includes("VEGAN");
    const preferIndian = prefs.includes("INDIAN_HOME_STYLE") || prefs.length === 0 || prefs.includes("NONE");

    const eligibleFoods = allFoods.filter((f) => {
      if (isVegan && (f.category === "Dairy & Protein" || f.category === "Meat & Poultry")) {
        return false;
      }
      if (isVeg && f.category === "Meat & Poultry") {
        return false;
      }
      return true;
    });

    const findSlug = (slug: string) => eligibleFoods.find((f) => f.slug === slug);

    const suggestions: MealSuggestionDTO[] = [];
    const remainingProtein = Math.max(0, targets.proteinG - proteinG);

    const dal = findSlug("toor-moong-dal-cooked");
    const roti = findSlug("whole-wheat-roti-chapati");
    const curd = findSlug("plain-curd-dahi");
    const paneer = findSlug("paneer-bhurji") ?? findSlug("paneer-fresh");
    const chilla = findSlug("moong-dal-chilla");
    const poha = findSlug("kanda-poha");
    const idli = findSlug("steamed-idli");

    if (preferIndian && dal && roti) {
      const mealItems = [dal, roti, ...(curd ? [curd] : [])];
      suggestions.push({
        title: "Balanced Indian Home Thali",
        mealType: "LUNCH",
        reason:
          remainingProtein > 25
            ? `Pairs complex carbs with lentil & dairy protein (${Math.round(remainingProtein)}g protein remaining today).`
            : "Steady-energy lunch aligned with Indian home-style staples.",
        foods: mealItems.map((f) => ({
          foodId: f.id,
          name: f.name,
          servingLabel: f.servingLabel,
          calories: f.calories,
          proteinG: f.proteinG,
        })),
        totalCalories: Math.round(mealItems.reduce((s, f) => s + f.calories, 0)),
        totalProteinG: Math.round(mealItems.reduce((s, f) => s + f.proteinG, 0) * 10) / 10,
      });
    }

    if (chilla || poha || idli) {
      const breakfastItems = [chilla ?? idli ?? poha!].concat(curd ? [curd] : []);
      suggestions.push({
        title: "Light Protein-Forward Indian Breakfast",
        mealType: "BREAKFAST",
        reason: "Quick morning fuel using verified IFCT staple portions.",
        foods: breakfastItems.map((f) => ({
          foodId: f.id,
          name: f.name,
          servingLabel: f.servingLabel,
          calories: f.calories,
          proteinG: f.proteinG,
        })),
        totalCalories: Math.round(breakfastItems.reduce((s, f) => s + f.calories, 0)),
        totalProteinG: Math.round(breakfastItems.reduce((s, f) => s + f.proteinG, 0) * 10) / 10,
      });
    }

    if (paneer && !isVegan) {
      suggestions.push({
        title: "High-Protein Recovery Plate",
        mealType: "DINNER",
        reason: "Supports daily protein target without refined sugars.",
        foods: [
          {
            foodId: paneer.id,
            name: paneer.name,
            servingLabel: paneer.servingLabel,
            calories: paneer.calories,
            proteinG: paneer.proteinG,
          },
        ],
        totalCalories: Math.round(paneer.calories),
        totalProteinG: Math.round(paneer.proteinG * 10) / 10,
      });
    }

    const overview: NutritionDailyOverviewDTO = {
      date: dateKey,
      totals: {
        calories: Math.round(calories),
        proteinG: Math.round(proteinG * 10) / 10,
        carbsG: Math.round(carbsG * 10) / 10,
        fatG: Math.round(fatG * 10) / 10,
      },
      targets,
      waterConsumedMl,
      logs: logs.map((log) => ({
        id: log.id,
        logDate: log.logDate.toISOString().slice(0, 10),
        mealType: log.mealType,
        notes: log.notes,
        createdAt: log.createdAt.toISOString(),
        items: log.items.map((item) => ({
          id: item.id,
          foodId: item.foodId,
          quantity: item.quantity,
          portionLabel: item.portionLabel,
          isEstimated: item.isEstimated,
          confirmedByUser: item.confirmedByUser,
          foodNameSnapshot: item.foodNameSnapshot,
          caloriesSnapshot: item.caloriesSnapshot,
          proteinSnapshotG: item.proteinSnapshotG,
          carbsSnapshotG: item.carbsSnapshotG,
          fatSnapshotG: item.fatSnapshotG,
        })),
      })),
      waterLogs: waterLogs.map((w) => ({
        id: w.id,
        amountMl: w.amountMl,
        loggedAt: w.loggedAt.toISOString(),
      })),
      suggestions,
    };

    return res.json({ success: true, data: overview });
  } catch (err) {
    return next(err);
  }
});

nutritionRouter.post(
  "/logs",
  validateBody(createNutritionLogSchema),
  async (req, res, next) => {
    try {
      const input = req.body as CreateNutritionLogInput;
      const userId = req.auth!.userId;
      const logDate = parseDateOnly(input.logDate);

      const foodIds = input.items
        .map((i) => i.foodId)
        .filter((id): id is string => Boolean(id));

      const foods = foodIds.length
        ? await prisma.food.findMany({ where: { id: { in: foodIds } } })
        : [];
      const foodMap = new Map(foods.map((f) => [f.id, f]));

      const resolvedItems = input.items.map((item) => {
        if (item.foodId) {
          const dbFood = foodMap.get(item.foodId);
          if (!dbFood) {
            throw AppError.badRequest("Referenced food item does not exist");
          }
          return {
            foodId: dbFood.id,
            quantity: item.quantity,
            portionLabel: item.portionLabel || dbFood.servingLabel,
            isEstimated: item.isEstimated,
            confirmedByUser: item.confirmedByUser,
            foodNameSnapshot: dbFood.name,
            caloriesSnapshot: Math.round(dbFood.calories * item.quantity * 10) / 10,
            proteinSnapshotG: Math.round(dbFood.proteinG * item.quantity * 10) / 10,
            carbsSnapshotG: Math.round(dbFood.carbsG * item.quantity * 10) / 10,
            fatSnapshotG: Math.round(dbFood.fatG * item.quantity * 10) / 10,
          };
        }

        // Custom / estimated food entry requires explicit confirmation
        if (
          item.calories === undefined ||
          item.proteinG === undefined ||
          item.carbsG === undefined ||
          item.fatG === undefined
        ) {
          throw AppError.badRequest(
            "Custom food entries require calories, protein, carbs, and fat estimates"
          );
        }

        return {
          foodId: null,
          quantity: item.quantity,
          portionLabel: item.portionLabel,
          isEstimated: true,
          confirmedByUser: item.confirmedByUser,
          foodNameSnapshot: item.customFoodName ?? "Custom Food",
          caloriesSnapshot: Math.round(item.calories * item.quantity * 10) / 10,
          proteinSnapshotG: Math.round(item.proteinG * item.quantity * 10) / 10,
          carbsSnapshotG: Math.round(item.carbsG * item.quantity * 10) / 10,
          fatSnapshotG: Math.round(item.fatG * item.quantity * 10) / 10,
        };
      });

      const created = await prisma.nutritionLog.create({
        data: {
          userId,
          logDate,
          mealType: input.mealType,
          notes: input.notes ?? null,
          items: {
            create: resolvedItems,
          },
        },
        include: { items: true },
      });

      return res.status(201).json({
        success: true,
        data: {
          log: {
            id: created.id,
            logDate: created.logDate.toISOString().slice(0, 10),
            mealType: created.mealType,
            notes: created.notes,
            createdAt: created.createdAt.toISOString(),
            items: created.items,
          },
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

nutritionRouter.delete("/logs/:logId", async (req, res, next) => {
  try {
    const existing = await prisma.nutritionLog.findUnique({
      where: { id: req.params.logId },
    });
    if (!existing) return next(AppError.notFound("Meal log not found"));
    if (existing.userId !== req.auth!.userId) return next(AppError.forbidden());

    await prisma.nutritionLog.delete({ where: { id: existing.id } });
    return res.json({ success: true, data: { deletedId: existing.id } });
  } catch (err) {
    return next(err);
  }
});

nutritionRouter.post(
  "/water",
  validateBody(createWaterLogSchema),
  async (req, res, next) => {
    try {
      const input = req.body as CreateWaterLogInput;
      const waterLog = await prisma.waterLog.create({
        data: {
          userId: req.auth!.userId,
          amountMl: input.amountMl,
          loggedAt: input.loggedAt ? new Date(input.loggedAt) : new Date(),
        },
      });

      return res.status(201).json({
        success: true,
        data: {
          waterLog: {
            id: waterLog.id,
            amountMl: waterLog.amountMl,
            loggedAt: waterLog.loggedAt.toISOString(),
          },
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

nutritionRouter.delete("/water/:waterId", async (req, res, next) => {
  try {
    const existing = await prisma.waterLog.findUnique({
      where: { id: req.params.waterId },
    });
    if (!existing) return next(AppError.notFound("Water entry not found"));
    if (existing.userId !== req.auth!.userId) return next(AppError.forbidden());

    await prisma.waterLog.delete({ where: { id: existing.id } });
    return res.json({ success: true, data: { deletedId: existing.id } });
  } catch (err) {
    return next(err);
  }
});
