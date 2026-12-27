import "dotenv/config";
import { z } from "zod";

const DEV_FALLBACK_JWT_SECRET = "wellora-v2-test-jwt-secret-key-2026";

function emptyToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
}

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "");
}

function normalizeUrlWithProtocol(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `http://${trimmed}`;
}

const envSchema = z
  .object({
    NODE_ENV: z.preprocess(
      emptyToUndefined,
      z.enum(["development", "test", "production"]).default("development")
    ),
    PORT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(65535).default(5002)
    ),
    DATABASE_URL: z
      .string()
      .trim()
      .min(1, "DATABASE_URL is required")
      .refine(
        (v) => v.startsWith("postgres://") || v.startsWith("postgresql://"),
        "DATABASE_URL must be a valid PostgreSQL connection string"
      ),
    FRONTEND_ORIGIN: z.preprocess(
      emptyToUndefined,
      z.string().min(1).default("http://localhost:3000")
    ),
    JWT_SECRET: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .min(16, "JWT_SECRET must be at least 16 characters")
        .default(DEV_FALLBACK_JWT_SECRET)
    ),
    JWT_EXPIRES_IN: z.preprocess(emptyToUndefined, z.string().default("7d")),
    COOKIE_NAME: z.preprocess(
      emptyToUndefined,
      z.string().default("wellora_session")
    ),
    COOKIE_SECURE: z
      .string()
      .optional()
      .transform((v) => v?.trim().toLowerCase() === "true"),
    AI_SERVICE_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .default("http://127.0.0.1:8000")
        .transform(normalizeUrlWithProtocol)
        .pipe(z.string().url())
    ),
    REDIS_URL: z
      .string()
      .optional()
      .default("")
      .transform((v) => v.trim()),
  })
  .superRefine((data, ctx) => {
    if (
      data.NODE_ENV === "production" &&
      data.JWT_SECRET === DEV_FALLBACK_JWT_SECRET
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["JWT_SECRET"],
        message:
          "JWT_SECRET must be explicitly configured with a unique 16+ character secret in production",
      });
    }
  });

const parsedEnv = envSchema.parse(process.env);

export const allowedOrigins = parsedEnv.FRONTEND_ORIGIN.split(",")
  .map(normalizeOrigin)
  .filter(Boolean);

export const env = {
  ...parsedEnv,
  FRONTEND_ORIGIN: allowedOrigins[0] ?? "http://localhost:3000",
};
