import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5002),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:3000"),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET must be at least 16 characters")
    .default("wellora-v2-test-jwt-secret-key-2026"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  COOKIE_NAME: z.string().default("wellora_session"),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  AI_SERVICE_URL: z.string().url().default("http://127.0.0.1:8000"),
  REDIS_URL: z.string().optional().default(""),
});

export const env = envSchema.parse(process.env);
