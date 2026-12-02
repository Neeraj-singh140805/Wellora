"use client";

import type { GamificationOverviewDTO } from "@wellora/shared";
import { Award, CheckCircle2, Flame, ShieldCheck, Trophy, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { welloraApi } from "@/lib/api";

export default function ChallengesPage() {
  const [data, setData] = useState<GamificationOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await welloraApi.challenges.overview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load challenges");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleJoin(challengeId: string) {
    setBusyId(challengeId);
    try {
      await welloraApi.challenges.join(challengeId);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join challenge");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell requireOnboarding>
      <div className="space-y-6">
        <div className="border-b border-[#273027] pb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
            Milestones & Accountability
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
            Challenges, Achievements & Streaks
          </h1>
        </div>

        {error ? (
          <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <Card className="p-8 text-center text-sm text-[#9CA69A]">
            Syncing real event-driven achievements and challenge progress...
          </Card>
        ) : data ? (
          <>
            {/* Top Milestones */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[#9CA69A] uppercase mb-2">
                  <span>Workout Streak</span>
                  <Flame className="w-4 h-4 text-[#A5FF43]" />
                </div>
                <p className="text-3xl font-bold tabular-metrics text-[#A5FF43]">
                  {data.currentStreakDays} days
                </p>
              </Card>
              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[#9CA69A] uppercase mb-2">
                  <span>Completed Workouts</span>
                  <CheckCircle2 className="w-4 h-4 text-[#A5FF43]" />
                </div>
                <p className="text-3xl font-bold tabular-metrics text-[#F5F7F2]">
                  {data.totalCompletedWorkouts}
                </p>
              </Card>
              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[#9CA69A] uppercase mb-2">
                  <span>Personal Records</span>
                  <Trophy className="w-4 h-4 text-[#A5FF43]" />
                </div>
                <p className="text-3xl font-bold tabular-metrics text-[#F5F7F2]">
                  {data.totalPersonalRecords}
                </p>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Challenges */}
              <div className="lg:col-span-7 space-y-6">
                <Card className="p-6 space-y-4">
                  <h2 className="text-lg font-semibold text-[#F5F7F2]">
                    Active Challenges
                  </h2>
                  <div className="space-y-3">
                    {data.challenges.map((c) => {
                      const pct = Math.min(
                        100,
                        Math.round((c.userProgress / Math.max(1, c.targetValue)) * 100)
                      );
                      return (
                        <div
                          key={c.id}
                          className="rounded-xl bg-[#101510] border border-[#273027] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-semibold text-[#F5F7F2]">
                                {c.title}
                              </h3>
                              <p className="text-xs text-[#9CA69A] mt-0.5">
                                {c.description}
                              </p>
                            </div>
                            <Badge tone={c.completedAt ? "accent" : "muted"}>
                              {c.completedAt
                                ? "Completed"
                                : c.joined
                                  ? "Joined"
                                  : `${c.participantsCount} joined`}
                            </Badge>
                          </div>

                          {c.joined ? (
                            <div className="space-y-1.5">
                              <div className="flex justify-between text-xs tabular-metrics">
                                <span className="text-[#9CA69A]">Live Progress</span>
                                <span className="text-[#A5FF43] font-semibold">
                                  {c.userProgress} / {c.targetValue} ({pct}%)
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[#151B15] overflow-hidden">
                                <div
                                  className="h-full bg-[#A5FF43]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              loading={busyId === c.id}
                              onClick={() => void handleJoin(c.id)}
                            >
                              Join Challenge
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Card>

                {/* Achievements */}
                <Card className="p-6 space-y-4">
                  <h2 className="text-lg font-semibold text-[#F5F7F2] flex items-center gap-2">
                    <Award className="w-5 h-5 text-[#A5FF43]" />
                    Achievements (Event-Driven)
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {data.achievements.map((a) => (
                      <div
                        key={a.id}
                        className={`rounded-xl border p-4 ${
                          a.unlocked
                            ? "bg-[#A5FF43]/10 border-[#A5FF43]/40"
                            : "bg-[#101510] border-[#273027] opacity-70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#F5F7F2]">
                            {a.title}
                          </span>
                          <ShieldCheck
                            className={`w-4 h-4 ${
                              a.unlocked ? "text-[#A5FF43]" : "text-[#9CA69A]"
                            }`}
                          />
                        </div>
                        <p className="text-xs text-[#9CA69A] mt-1">{a.description}</p>
                        <p className="text-[11px] text-[#A5FF43] mt-2">
                          {a.unlocked && a.unlockedAt
                            ? `Unlocked ${new Date(a.unlockedAt).toLocaleDateString()}`
                            : "Locked — complete action to unlock"}
                        </p>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>

              {/* Leaderboard */}
              <Card className="lg:col-span-5 p-6 space-y-4 h-fit">
                <h2 className="text-lg font-semibold text-[#F5F7F2] flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#A5FF43]" />
                  Community Consistency Leaderboard
                </h2>
                <div className="space-y-2">
                  {data.leaderboard.map((row) => (
                    <div
                      key={row.rank}
                      className={`rounded-xl px-4 py-3 border flex items-center justify-between ${
                        row.isCurrentUser
                          ? "bg-[#A5FF43]/12 border-[#A5FF43]/40"
                          : "bg-[#101510] border-[#273027]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold tabular-metrics text-[#A5FF43] w-6">
                          #{row.rank}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-[#F5F7F2]">
                            {row.displayName}{" "}
                            {row.isCurrentUser ? "(You)" : ""}
                          </p>
                          <p className="text-xs text-[#9CA69A]">
                            {row.achievementsCount} achievement(s)
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold tabular-metrics text-[#F5F7F2]">
                        {row.completedSessions} workouts
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
