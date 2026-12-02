"use client";

import type { AnalyticsOverviewDTO } from "@wellora/shared";
import {
  Activity,
  BarChart3,
  Flame,
  TrendingUp,
  Trophy,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { Badge, Card } from "@/components/ui/Card";
import { welloraApi } from "@/lib/api";

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AnalyticsOverviewDTO | null>(null);
  const [selectedExId, setSelectedExId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await welloraApi.analytics.overview(days);
      setData(res);
      if (res.strengthProgression.length > 0 && !selectedExId) {
        setSelectedExId(res.strengthProgression[0].exerciseId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [days, selectedExId]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const activeProgression =
    data?.strengthProgression.find((s) => s.exerciseId === selectedExId) ??
    data?.strengthProgression[0] ??
    null;

  return (
    <AppShell requireOnboarding>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#273027] pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
              Performance Telemetry
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
              Analytics & Progression
            </h1>
          </div>
          <div className="flex gap-2">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  days === d
                    ? "bg-[#A5FF43] border-[#A5FF43] text-[#080B08]"
                    : "bg-[#151B15] border-[#273027] text-[#9CA69A]"
                }`}
              >
                {d}D
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <Card className="p-8 text-center text-sm text-[#9CA69A]">
            Aggregating PostgreSQL training & nutrition telemetry...
          </Card>
        ) : data ? (
          <>
            {/* Top Consistency KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="p-5">
                <span className="text-xs uppercase text-[#9CA69A] block">
                  Consistency ({data.rangeDays}d)
                </span>
                <span className="text-3xl font-bold tabular-metrics text-[#A5FF43] mt-1 block">
                  {data.consistency.consistencyPercent}%
                </span>
                <span className="text-xs text-[#9CA69A] tabular-metrics">
                  {data.consistency.completedSessionsInRange} /{" "}
                  {data.consistency.targetSessionsInRange} sessions
                </span>
              </Card>
              <Card className="p-5">
                <span className="text-xs uppercase text-[#9CA69A] block">
                  Training Volume
                </span>
                <span className="text-3xl font-bold tabular-metrics text-[#F5F7F2] mt-1 block">
                  {data.consistency.totalVolumeKg.toLocaleString()} kg
                </span>
                <span className="text-xs text-[#9CA69A] tabular-metrics">
                  {data.consistency.totalTrainingMinutes} active minutes
                </span>
              </Card>
              <Card className="p-5">
                <span className="text-xs uppercase text-[#9CA69A] flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#A5FF43]" />
                  Active / Best Streak
                </span>
                <span className="text-3xl font-bold tabular-metrics text-[#F5F7F2] mt-1 block">
                  {data.consistency.currentStreakDays}d{" "}
                  <span className="text-sm text-[#9CA69A]">
                    / {data.consistency.longestStreakDays}d
                  </span>
                </span>
                <span className="text-xs text-[#9CA69A]">Consecutive training days</span>
              </Card>
              <Card className="p-5">
                <span className="text-xs uppercase text-[#9CA69A] block">
                  Avg Daily Intake
                </span>
                <span className="text-3xl font-bold tabular-metrics text-[#F5F7F2] mt-1 block">
                  {data.goalProgress.avgDailyCalories} kcal
                </span>
                <span className="text-xs text-[#9CA69A] tabular-metrics">
                  Target: {data.goalProgress.dailyCalorieTarget} kcal
                </span>
              </Card>
            </div>

            {/* Weekly Performance Report */}
            <Card className="p-6 space-y-3 border-[#A5FF43]/30">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#F5F7F2] flex items-center gap-2">
                  <Activity className="w-5 h-5 text-[#A5FF43]" />
                  Performance Summary Report
                </h2>
                <Badge tone="accent">Live DB Report</Badge>
              </div>
              <p className="text-sm text-[#F5F7F2]">{data.weeklyReport.summary}</p>
              <ul className="space-y-1 text-xs text-[#9CA69A]">
                {data.weeklyReport.highlights.map((h, i) => (
                  <li key={i}>• {h}</li>
                ))}
              </ul>
            </Card>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Weekly Volume Chart */}
              <Card className="p-6">
                <h3 className="text-base font-semibold text-[#F5F7F2] mb-4 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#A5FF43]" />
                  Weekly Training Volume (kg)
                </h3>
                {data.weeklyFrequency.length === 0 ? (
                  <div className="h-56 flex items-center justify-center text-xs text-[#9CA69A] border border-dashed border-[#273027] rounded-xl">
                    Complete workouts with weighted sets to plot weekly training volume.
                  </div>
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.weeklyFrequency}>
                        <CartesianGrid stroke="#273027" strokeDasharray="3 3" />
                        <XAxis dataKey="weekLabel" stroke="#9CA69A" fontSize={12} />
                        <YAxis stroke="#9CA69A" fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#101510",
                            borderColor: "#273027",
                            borderRadius: "12px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="volumeKg"
                          stroke="#A5FF43"
                          fill="#A5FF43"
                          fillOpacity={0.18}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              {/* Weekly Frequency & Duration */}
              <Card className="p-6">
                <h3 className="text-base font-semibold text-[#F5F7F2] mb-4">
                  Weekly Sessions & Active Minutes
                </h3>
                {data.weeklyFrequency.length === 0 ? (
                  <div className="h-56 flex items-center justify-center text-xs text-[#9CA69A] border border-dashed border-[#273027] rounded-xl">
                    No completed workout sessions recorded in this range.
                  </div>
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.weeklyFrequency}>
                        <CartesianGrid stroke="#273027" strokeDasharray="3 3" />
                        <XAxis dataKey="weekLabel" stroke="#9CA69A" fontSize={12} />
                        <YAxis stroke="#9CA69A" fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#101510",
                            borderColor: "#273027",
                            borderRadius: "12px",
                          }}
                        />
                        <Bar dataKey="minutes" fill="#A5FF43" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              {/* Strength Progression */}
              <Card className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h3 className="text-base font-semibold text-[#F5F7F2] flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#A5FF43]" />
                    Strength Progression (Est. 1RM)
                  </h3>
                  {data.strengthProgression.length > 0 ? (
                    <select
                      value={activeProgression?.exerciseId ?? ""}
                      onChange={(e) => setSelectedExId(e.target.value)}
                      className="px-3 py-1.5 rounded-lg bg-[#101510] border border-[#273027] text-xs text-[#F5F7F2]"
                    >
                      {data.strengthProgression.map((s) => (
                        <option key={s.exerciseId} value={s.exerciseId}>
                          {s.exerciseName}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
                {!activeProgression ? (
                  <div className="h-56 flex items-center justify-center text-xs text-[#9CA69A] border border-dashed border-[#273027] rounded-xl">
                    Log weighted sets to track estimated 1RM progression.
                  </div>
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={activeProgression.points}>
                        <CartesianGrid stroke="#273027" strokeDasharray="3 3" />
                        <XAxis dataKey="date" stroke="#9CA69A" fontSize={12} />
                        <YAxis stroke="#9CA69A" fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#101510",
                            borderColor: "#273027",
                            borderRadius: "12px",
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="estimatedOneRepMaxKg"
                          stroke="#A5FF43"
                          strokeWidth={2}
                          dot={{ r: 4 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              {/* Nutrition History */}
              <Card className="p-6">
                <h3 className="text-base font-semibold text-[#F5F7F2] mb-4 flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-[#A5FF43]" />
                  Nutrition Calorie History
                </h3>
                {data.nutritionHistory.length === 0 ? (
                  <div className="h-56 flex items-center justify-center text-xs text-[#9CA69A] border border-dashed border-[#273027] rounded-xl">
                    Log meals in Nutrition & Water to visualize calorie and protein trends.
                  </div>
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.nutritionHistory}>
                        <CartesianGrid stroke="#273027" strokeDasharray="3 3" />
                        <XAxis dataKey="date" stroke="#9CA69A" fontSize={12} />
                        <YAxis stroke="#9CA69A" fontSize={12} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#101510",
                            borderColor: "#273027",
                            borderRadius: "12px",
                          }}
                        />
                        <Bar dataKey="calories" fill="#C1FF76" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            </div>

            {/* Personal Records */}
            <Card className="p-6">
              <h3 className="text-lg font-semibold text-[#F5F7F2] mb-4 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#A5FF43]" />
                All-Time Personal Records
              </h3>
              {data.personalRecords.length === 0 ? (
                <p className="text-xs text-[#9CA69A]">
                  No completed weighted or bodyweight PRs recorded yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {data.personalRecords.map((pr) => (
                    <div
                      key={pr.exerciseId}
                      className="rounded-xl bg-[#101510] border border-[#273027] p-4 flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#F5F7F2]">
                          {pr.exerciseName}
                        </p>
                        <p className="text-xs text-[#9CA69A]">{pr.primaryMuscle}</p>
                      </div>
                      <div className="text-right tabular-metrics">
                        <p className="text-sm font-bold text-[#A5FF43]">
                          {pr.maxWeightKg ? `${pr.maxWeightKg} kg` : "BW"} × {pr.bestReps}
                        </p>
                        {pr.estimatedOneRepMaxKg ? (
                          <p className="text-[11px] text-[#9CA69A]">
                            1RM: {pr.estimatedOneRepMaxKg} kg
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
