"use client";

import {
  EXPERIENCE_LEVEL_LABELS,
  FITNESS_GOAL_LABELS,
  type DashboardSummaryDTO,
} from "@wellora/shared";
import {
  Activity,
  AlertCircle,
  Brain,
  CalendarCheck,
  Camera,
  Droplets,
  Dumbbell,
  Flame,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  Utensils,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { welloraApi } from "@/lib/api";

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await welloraApi.dashboard.summary();
      setSummary(data);
    } catch {
      setError("Failed to load live dashboard telemetry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <AppShell requireOnboarding>
      <div className="space-y-6">
        {/* Top Welcome Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#273027] pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
              Command Center
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F5F7F2]">
              Welcome back, {summary?.user.name ?? "Athlete"}
            </h1>
            {summary?.user.fitnessGoals.length ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {summary.user.experienceLevel ? (
                  <Badge tone="accent">
                    {EXPERIENCE_LEVEL_LABELS[summary.user.experienceLevel]}
                  </Badge>
                ) : null}
                {summary.user.fitnessGoals.map((goal) => (
                  <Badge key={goal} tone="muted">
                    {FITNESS_GOAL_LABELS[goal]}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadSummary()}
              disabled={loading}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Link
              href="/onboarding"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#A5FF43] text-[#080B08] text-xs font-semibold hover:bg-[#C1FF76] transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Edit Blueprint
            </Link>
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((item) => (
              <Card key={item} className="p-5 h-32 animate-pulse bg-[#151B15]" >
                <div className="h-3 w-24 bg-[#273027] rounded mb-4" />
                <div className="h-8 w-20 bg-[#273027] rounded" />
              </Card>
            ))}
          </div>
        ) : error ? (
          <Card className="p-6 border-[#FF5C5C]/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-[#FF5C5C]">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Telemetry Error</p>
                  <p className="text-xs text-[#9CA69A]">{error}</p>
                </div>
              </div>
              <Button size="sm" onClick={() => void loadSummary()}>
                Retry
              </Button>
            </div>
          </Card>
        ) : summary ? (
          <>
            {/* 4 Key Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-3">
                  <span>Weekly Completion</span>
                  <CalendarCheck className="w-4 h-4 text-[#A5FF43]" />
                </div>
                <div className="text-3xl font-bold tabular-metrics text-[#F5F7F2]">
                  {summary.weeklyActivity.sessionsCompletedThisWeek}
                  <span className="text-base font-medium text-[#9CA69A]">
                    {" "}
                    / {summary.weeklyActivity.weeklyTargetSessions}
                  </span>
                </div>
                <p className="text-xs text-[#9CA69A] mt-1.5 tabular-metrics">
                  {summary.weeklyActivity.completionRatePercent}% of weekly target
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-3">
                  <span>Active Streak</span>
                  <Flame className="w-4 h-4 text-[#A5FF43]" />
                </div>
                <div className="text-3xl font-bold tabular-metrics text-[#F5F7F2]">
                  {summary.weeklyActivity.currentStreakDays}
                  <span className="text-base font-medium text-[#9CA69A]"> days</span>
                </div>
                <p className="text-xs text-[#9CA69A] mt-1.5 tabular-metrics">
                  {summary.weeklyActivity.totalMinutesThisWeek} min trained this week
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-3">
                  <span>Nutrition Today</span>
                  <Utensils className="w-4 h-4 text-[#A5FF43]" />
                </div>
                <div className="text-3xl font-bold tabular-metrics text-[#F5F7F2]">
                  {summary.nutritionSummary.caloriesConsumed}
                  <span className="text-base font-medium text-[#9CA69A]">
                    {" "}
                    / {summary.nutritionSummary.caloriesTarget} kcal
                  </span>
                </div>
                <p className="text-xs text-[#9CA69A] mt-1.5 tabular-metrics">
                  {summary.nutritionSummary.mealsLoggedToday} meal
                  {summary.nutritionSummary.mealsLoggedToday === 1 ? "" : "s"} logged today
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-3">
                  <span>Hydration</span>
                  <Droplets className="w-4 h-4 text-[#A5FF43]" />
                </div>
                <div className="text-3xl font-bold tabular-metrics text-[#F5F7F2]">
                  {summary.waterIntake.consumedMl}
                  <span className="text-base font-medium text-[#9CA69A]">
                    {" "}
                    / {summary.waterIntake.targetMl} ml
                  </span>
                </div>
                <p className="text-xs text-[#9CA69A] mt-1.5">
                  Daily target calibrated from profile
                </p>
              </Card>
            </div>

            {/* Primary Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left 8 Columns */}
              <div className="lg:col-span-8 space-y-6">
                {/* Today's Workout */}
                <Card className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5">
                      <Dumbbell className="w-5 h-5 text-[#A5FF43]" />
                      <h2 className="text-lg font-semibold text-[#F5F7F2]">
                        Today&apos;s Workout
                      </h2>
                    </div>
                    <Badge
                      tone={
                        summary.todaysWorkout.status === "COMPLETED"
                          ? "accent"
                          : "muted"
                      }
                    >
                      {summary.todaysWorkout.status === "NO_PLAN"
                        ? "No Active Plan"
                        : summary.todaysWorkout.status}
                    </Badge>
                  </div>

                  {summary.todaysWorkout.hasActivePlan ? (
                    <div className="rounded-xl bg-[#101510] border border-[#273027] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs uppercase tracking-wider text-[#A5FF43] font-semibold">
                          {summary.todaysWorkout.planName}
                        </p>
                        <h3 className="text-base font-semibold text-[#F5F7F2] mt-1">
                          {summary.todaysWorkout.dayTitle}
                        </h3>
                        <p className="text-xs text-[#9CA69A] mt-1 tabular-metrics">
                          {summary.todaysWorkout.plannedExercisesCount} exercises •{" "}
                          {summary.todaysWorkout.estimatedMinutes} min target
                        </p>
                      </div>
                      <Link
                        href="/workouts"
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#A5FF43] text-[#080B08] text-xs font-semibold hover:bg-[#C1FF76] transition-colors"
                      >
                        <Dumbbell className="w-3.5 h-3.5" />
                        Open in Workout Studio
                      </Link>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#101510] border border-dashed border-[#273027] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#F5F7F2]">
                          No workout plan scheduled yet
                        </p>
                        <p className="text-xs text-[#9CA69A] mt-1 leading-relaxed">
                          Your training split preferences ({summary.user.workoutFrequencyPerWeek ?? 3} days/week) are saved in PostgreSQL. Build or auto-generate your starter plan now.
                        </p>
                      </div>
                      <Link
                        href="/workouts"
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#A5FF43] text-[#080B08] text-xs font-semibold hover:bg-[#C1FF76] transition-colors flex-shrink-0"
                      >
                        <Dumbbell className="w-3.5 h-3.5" />
                        Open Workout Studio
                      </Link>
                    </div>
                  )}
                </Card>

                {/* Weekly Activity Chart */}
                <Card className="p-6">
                  <div className="flex items-center justify-between mb-5">
                    <div className="flex items-center gap-2.5">
                      <Activity className="w-5 h-5 text-[#A5FF43]" />
                      <h2 className="text-lg font-semibold text-[#F5F7F2]">
                        Weekly Activity (Minutes)
                      </h2>
                    </div>
                    <span className="text-xs text-[#9CA69A]">
                      Last 7 days (PostgreSQL live query)
                    </span>
                  </div>

                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.weeklyActivity.days}>
                        <XAxis
                          dataKey="label"
                          stroke="#9CA69A"
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          stroke="#9CA69A"
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#101510",
                            borderColor: "#273027",
                            borderRadius: "12px",
                            color: "#F5F7F2",
                          }}
                        />
                        <Bar
                          dataKey="minutes"
                          fill="#A5FF43"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                {/* Nutrition Macro Summary */}
                <Card className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <Utensils className="w-5 h-5 text-[#A5FF43]" />
                      <h2 className="text-lg font-semibold text-[#F5F7F2]">
                        Nutrition & Macro Targets
                      </h2>
                    </div>
                    <Link
                      href="/profile"
                      className="text-xs font-medium text-[#A5FF43] hover:text-[#C1FF76]"
                    >
                      Adjust Targets →
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      {
                        label: "Protein",
                        current: summary.nutritionSummary.proteinG,
                        target: summary.nutritionSummary.proteinTargetG,
                      },
                      {
                        label: "Carbs",
                        current: summary.nutritionSummary.carbsG,
                        target: summary.nutritionSummary.carbsTargetG,
                      },
                      {
                        label: "Fat",
                        current: summary.nutritionSummary.fatG,
                        target: summary.nutritionSummary.fatTargetG,
                      },
                    ].map((macro) => {
                      const pct = Math.min(
                        100,
                        Math.round((macro.current / Math.max(1, macro.target)) * 100)
                      );
                      return (
                        <div
                          key={macro.label}
                          className="rounded-xl bg-[#101510] border border-[#273027] p-4"
                        >
                          <div className="flex items-center justify-between text-xs text-[#9CA69A] mb-2">
                            <span>{macro.label}</span>
                            <span className="tabular-metrics text-[#F5F7F2] font-semibold">
                              {macro.current}g / {macro.target}g
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#151B15] overflow-hidden">
                            <div
                              className="h-full bg-[#A5FF43]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              </div>

              {/* Right 4 Columns */}
              <div className="lg:col-span-4 space-y-6">
                {/* AI Coach Recommendations */}
                <Card className="p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2.5">
                      <Brain className="w-5 h-5 text-[#A5FF43]" />
                      <h2 className="text-lg font-semibold text-[#F5F7F2]">
                        Coach Insights
                      </h2>
                    </div>
                    <Link
                      href="/coach"
                      className="text-xs font-medium text-[#A5FF43] hover:text-[#C1FF76]"
                    >
                      Open AI Coach →
                    </Link>
                  </div>

                  {summary.recommendations.length === 0 ? (
                    <p className="text-xs text-[#9CA69A]">
                      Complete onboarding to generate calibrated training and recovery targets.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {summary.recommendations.map((rec) => (
                        <div
                          key={rec.id}
                          className="rounded-xl bg-[#101510] border border-[#273027] p-4"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-xs font-semibold text-[#A5FF43] uppercase tracking-wider">
                              {rec.source === "AI_STORED"
                                ? "AI Coach"
                                : "Profile Baseline"}
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-[#F5F7F2] mb-1">
                            {rec.title}
                          </h3>
                          <p className="text-xs text-[#9CA69A] leading-relaxed">
                            {rec.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Progress Overview */}
                <Card className="p-6">
                  <div className="flex items-center gap-2.5 mb-4">
                    <TrendingUp className="w-5 h-5 text-[#A5FF43]" />
                    <h2 className="text-lg font-semibold text-[#F5F7F2]">
                      Progress Overview
                    </h2>
                  </div>
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA69A]">Completed Workouts</span>
                      <span className="font-semibold tabular-metrics">
                        {summary.progressOverview.totalCompletedWorkouts}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA69A]">Calories Burned</span>
                      <span className="font-semibold tabular-metrics">
                        {summary.progressOverview.totalCaloriesBurned} kcal
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA69A]">Logged Weight</span>
                      <span className="font-semibold tabular-metrics">
                        {summary.progressOverview.latestWeightKg !== null
                          ? `${summary.progressOverview.latestWeightKg} kg`
                          : "Not set"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA69A]">Target Weight</span>
                      <span className="font-semibold tabular-metrics">
                        {summary.progressOverview.targetWeightKg !== null
                          ? `${summary.progressOverview.targetWeightKg} kg`
                          : "Not set"}
                      </span>
                    </div>
                  </div>
                </Card>

                {/* Recent Activity */}
                <Card className="p-6">
                  <h2 className="text-lg font-semibold text-[#F5F7F2] mb-4">
                    Recent Activity
                  </h2>
                  {summary.recentActivity.length === 0 ? (
                    <div className="rounded-xl bg-[#101510] border border-dashed border-[#273027] p-4 text-xs text-[#9CA69A]">
                      No workouts, meals, or recovery check-ins logged yet. Real activity entries appear here as you train.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {summary.recentActivity.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl bg-[#101510] border border-[#273027] p-3"
                        >
                          <p className="text-sm font-medium text-[#F5F7F2]">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#9CA69A] mt-0.5">
                            {item.subtitle}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Quick Actions */}
                <Card className="p-6">
                  <h2 className="text-lg font-semibold text-[#F5F7F2] mb-3">
                    Quick Actions
                  </h2>
                  <div className="space-y-2">
                    <Link
                      href="/workouts"
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] hover:border-[#A5FF43]/40 text-sm text-[#F5F7F2] transition-colors"
                    >
                      <span>Start Workout / Manage Plans</span>
                      <Dumbbell className="w-4 h-4 text-[#A5FF43]" />
                    </Link>
                    <Link
                      href="/vision"
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] hover:border-[#A5FF43]/40 text-sm text-[#F5F7F2] transition-colors"
                    >
                      <span>Analyze Form (Camera)</span>
                      <Camera className="w-4 h-4 text-[#A5FF43]" />
                    </Link>
                    <Link
                      href="/nutrition"
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] hover:border-[#A5FF43]/40 text-sm text-[#F5F7F2] transition-colors"
                    >
                      <span>Log Meal & Water Intake</span>
                      <Utensils className="w-4 h-4 text-[#A5FF43]" />
                    </Link>
                    <Link
                      href="/recovery"
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] hover:border-[#A5FF43]/40 text-sm text-[#F5F7F2] transition-colors"
                    >
                      <span>Daily Recovery Check-in</span>
                      <Activity className="w-4 h-4 text-[#A5FF43]" />
                    </Link>
                    <Link
                      href="/onboarding"
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] hover:border-[#A5FF43]/40 text-sm text-[#F5F7F2] transition-colors"
                    >
                      <span>Update Goals & Equipment</span>
                      <SlidersHorizontal className="w-4 h-4 text-[#A5FF43]" />
                    </Link>
                    <Link
                      href="/profile"
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] hover:border-[#A5FF43]/40 text-sm text-[#F5F7F2] transition-colors"
                    >
                      <span>Manage Profile & Measurements</span>
                      <UserCheck className="w-4 h-4 text-[#A5FF43]" />
                    </Link>
                  </div>
                </Card>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
