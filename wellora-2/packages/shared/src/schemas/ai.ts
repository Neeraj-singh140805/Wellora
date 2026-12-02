import { z } from "zod";

export const coachChatInputSchema = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  message: z
    .string()
    .trim()
    .min(1, "Enter a message for your AI Coach")
    .max(2000, "Message cannot exceed 2000 characters"),
});

export const aiWorkoutGenerationInputSchema = z.object({
  goalOverride: z.string().trim().max(60).nullable().optional(),
  daysPerWeek: z.number().int().min(1).max(7).nullable().optional(),
  focusNotes: z.string().trim().max(400).nullable().optional(),
  savePlan: z.boolean().default(true),
});

export const aiNutritionInterpretInputSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, "Describe what you ate (e.g., 2 rotis, 1 bowl dal, curd)")
    .max(600, "Description cannot exceed 600 characters"),
});

export type CoachChatInput = z.infer<typeof coachChatInputSchema>;
export type AIWorkoutGenerationInput = z.infer<typeof aiWorkoutGenerationInputSchema>;
export type AINutritionInterpretInput = z.infer<typeof aiNutritionInterpretInputSchema>;
