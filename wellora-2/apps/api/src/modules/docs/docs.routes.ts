import { Router } from "express";

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Wellora 2.0 API",
    version: "2.0.0",
    description: "AI-First Fitness & Performance Ecosystem REST API (Phase 1 & Phase 2)",
  },
  servers: [{ url: "/api/v1", description: "Version 1 API" }],
  paths: {
    "/health": { get: { summary: "Check API and PostgreSQL health" } },
    "/auth/register": { post: { summary: "Register a new user and issue httpOnly session cookie" } },
    "/auth/login": { post: { summary: "Authenticate user and issue httpOnly session cookie" } },
    "/auth/logout": { post: { summary: "Clear authentication session cookie" } },
    "/auth/me": { get: { summary: "Get current authenticated user and fitness profile" } },
    "/users/me": {
      get: { summary: "Get authenticated user profile" },
      patch: { summary: "Update authenticated user account fields" },
    },
    "/onboarding": {
      get: { summary: "Get current onboarding fitness profile" },
      put: { summary: "Save or update onboarding preferences and create fitness profile" },
    },
    "/dashboard/summary": {
      get: { summary: "Fetch real-time PostgreSQL dashboard metrics and recommendations" },
    },
    "/exercises": {
      get: { summary: "Search and filter exercise library" },
    },
    "/exercises/{id}": {
      get: { summary: "Get exercise details and muscle-matched substitutions" },
    },
    "/workouts/plans": {
      get: { summary: "List user's workout plans" },
      post: { summary: "Create workout plan" },
    },
    "/workouts/plans/starter": {
      post: { summary: "Generate a starter workout plan from user's FitnessProfile" },
    },
    "/workouts/plans/{planId}": {
      patch: { summary: "Edit workout plan or days/exercises" },
      delete: { summary: "Delete workout plan" },
    },
    "/workouts/planned-exercises/{plannedExerciseId}/substitute": {
      patch: { summary: "Swap a planned exercise while preserving historical session logs" },
    },
    "/workouts/sessions": {
      get: { summary: "List workout sessions and set logs" },
      post: { summary: "Start a workout session" },
    },
    "/workouts/sessions/{sessionId}/sets": {
      post: { summary: "Log or update a set with automatic PR detection" },
    },
    "/workouts/sessions/{sessionId}/complete": {
      patch: { summary: "Complete or abandon a workout session" },
    },
    "/workouts/records": {
      get: { summary: "Get personal records across completed workouts" },
    },
    "/nutrition/foods": {
      get: { summary: "Search verified IFCT/USDA food catalog (with Indian food filter)" },
    },
    "/nutrition/overview": {
      get: { summary: "Get daily nutrition totals, targets, meal logs, water logs, and suggestions" },
    },
    "/nutrition/logs": {
      post: { summary: "Log a meal with historical nutrition snapshots" },
    },
    "/nutrition/logs/{logId}": {
      delete: { summary: "Delete a meal log" },
    },
    "/nutrition/water": {
      post: { summary: "Log water intake" },
    },
    "/nutrition/water/{waterId}": {
      delete: { summary: "Delete a water entry" },
    },
    "/recovery": {
      get: { summary: "Get recovery history and rule-based rest-day suggestion" },
      put: { summary: "Create or update daily recovery check-in" },
    },
    "/recovery/{logId}": {
      delete: { summary: "Delete a recovery log" },
    },
    "/ai/sessions": {
      get: { summary: "List user's AI Coach chat sessions" },
    },
    "/ai/sessions/{sessionId}": {
      get: { summary: "Fetch messages for an AI Coach chat session" },
    },
    "/ai/chat": {
      post: { summary: "Send message to AI Coach (context-aware, safety-validated, persisted)" },
    },
    "/ai/workout-plan": {
      post: { summary: "Generate and optionally save an AI WorkoutPlan validated against Exercise catalog" },
    },
    "/ai/nutrition/interpret": {
      post: { summary: "Interpret natural-language meal descriptions using verified IFCT/USDA catalog" },
    },
    "/ai/recommendations/refresh": {
      post: { summary: "Generate and persist adaptive training/nutrition/recovery recommendations" },
    },
    "/vision/sessions": {
      get: { summary: "List user's pose form analysis session summaries" },
      post: { summary: "Save local MediaPipe pose form session summary (no video stored)" },
    },
    "/analytics/overview": {
      get: { summary: "Performance analytics (volume, frequency, strength progression, nutrition history, weekly report)" },
    },
    "/challenges": {
      get: { summary: "Challenges, achievements, streaks, and optional leaderboard" },
    },
    "/challenges/{id}/join": {
      post: { summary: "Join a challenge and sync progress" },
    },
    "/notifications": {
      get: { summary: "List user notifications" },
    },
    "/admin/overview": {
      get: { summary: "Admin-only platform, AI usage, error telemetry, and audit logs" },
    },
  },
};

export const docsRouter = Router();

docsRouter.get("/", (_req, res) => {
  res.json({ success: true, data: openApiSpec });
});
