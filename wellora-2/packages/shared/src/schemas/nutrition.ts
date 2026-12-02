import { z } from "zod";
import { MEAL_TYPES } from "../constants.js";

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const nutritionLogItemInputSchema = z
  .object({
    foodId: z.string().uuid().nullable().optional(),
    customFoodName: z.string().trim().min(2).max(120).nullable().optional(),
    quantity: z.number().positive("Quantity must be greater than 0").max(50).default(1),
    portionLabel: z.string().trim().min(1, "Portion label is required").max(80),
    isEstimated: z.boolean().default(false),
    confirmedByUser: z.boolean().default(true),
    calories: z.number().min(0).max(5000).optional(),
    proteinG: z.number().min(0).max(500).optional(),
    carbsG: z.number().min(0).max(1000).optional(),
    fatG: z.number().min(0).max(500).optional(),
  })
  .refine(
    (item) => Boolean(item.foodId || item.customFoodName),
    "Select a verified food item or provide a custom food name"
  )
  .refine(
    (item) => !item.isEstimated || item.confirmedByUser,
    "Estimated nutrition values must be confirmed before saving"
  );

export const createNutritionLogSchema = z.object({
  logDate: dateStringSchema,
  mealType: z.enum(MEAL_TYPES),
  notes: z.string().trim().max(300).nullable().optional(),
  items: z.array(nutritionLogItemInputSchema).min(1, "Add at least one food item").max(25),
});

export const createWaterLogSchema = z.object({
  amountMl: z
    .number({ invalid_type_error: "Amount must be a number" })
    .int()
    .min(50, "Minimum water entry is 50 ml")
    .max(4000, "Maximum single water entry is 4000 ml"),
  loggedAt: z.string().datetime().optional(),
});

export type CreateNutritionLogInput = z.infer<typeof createNutritionLogSchema>;
export type CreateWaterLogInput = z.infer<typeof createWaterLogSchema>;
