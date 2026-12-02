"use client";

import {
  RECOVERY_ENERGY_LABELS,
  RECOVERY_ENERGY_LEVELS,
  type RecoveryEnergyLevel,
  type RecoveryOverviewDTO,
} from "@wellora/shared";
import { CheckCircle2, HeartPulse, Info, Moon, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { welloraApi } from "@/lib/api";

export default function RecoveryPage() {
  const [overview, setOverview] = useState<RecoveryOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sleepHours, setSleepHours] = useState("7.5");
  const [sleepQuality, setSleepQuality] = useState("4");
  const [energyLevel, setEnergyLevel] = useState<RecoveryEnergyLevel>("HIGH");
  const [sorenessScore, setSorenessScore] = useState("3");
  const [stressScore, setStressScore] = useState("3");
  const [notes, setNotes] = useState("");

  const loadRecovery = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await welloraApi.recovery.overview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load recovery logs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRecovery();
  }, [loadRecovery]);

  async function handleSaveCheckIn(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSavedMsg("");
    try {
      await welloraApi.recovery.upsert({
        logDate,
        sleepHours: sleepHours.trim() ? Number(sleepHours) : null,
        sleepQuality: sleepQuality ? Number(sleepQuality) : null,
        energyLevel,
        sorenessScore: sorenessScore ? Number(sorenessScore) : null,
        stressScore: stressScore ? Number(stressScore) : null,
        notes: notes.trim() || null,
      });
      setSavedMsg(`Recovery check-in saved for ${logDate}.`);
      await loadRecovery();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save recovery check-in");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell requireOnboarding>
      <div className="space-y-6">
        <div className="border-b border-[#273027] pb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
            Recovery & Wellness
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
            Sleep, Soreness & Readiness
          </h1>
        </div>

        {error ? (
          <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
            {error}
          </div>
        ) : null}

        {/* Rest-Day Suggestion Card */}
        {overview ? (
          <Card className="p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <HeartPulse className="w-5 h-5 text-[#A5FF43]" />
                <h2 className="text-lg font-semibold text-[#F5F7F2]">
                  Training Readiness Guidance
                </h2>
              </div>
              <Badge
                tone={
                  overview.restDaySuggestion.shouldRest
                    ? "error"
                    : overview.restDaySuggestion.readinessLabel === "LIGHT_ACTIVITY"
                      ? "muted"
                      : "accent"
                }
              >
                {overview.restDaySuggestion.readinessLabel.replace(/_/g, " ")}
              </Badge>
            </div>

            <p className="text-sm text-[#F5F7F2]">
              {overview.restDaySuggestion.reason}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
              <div className="rounded-xl bg-[#101510] border border-[#273027] p-3">
                <span className="text-[#9CA69A] block">Consecutive Training</span>
                <span className="text-[#F5F7F2] font-bold tabular-metrics mt-0.5 block">
                  {overview.restDaySuggestion.metricsUsed.consecutiveTrainingDays} days
                </span>
              </div>
              <div className="rounded-xl bg-[#101510] border border-[#273027] p-3">
                <span className="text-[#9CA69A] block">Latest Sleep</span>
                <span className="text-[#F5F7F2] font-bold tabular-metrics mt-0.5 block">
                  {overview.restDaySuggestion.metricsUsed.latestSleepHours !== null
                    ? `${overview.restDaySuggestion.metricsUsed.latestSleepHours} hrs`
                    : "Not logged"}
                </span>
              </div>
              <div className="rounded-xl bg-[#101510] border border-[#273027] p-3">
                <span className="text-[#9CA69A] block">Latest Soreness</span>
                <span className="text-[#F5F7F2] font-bold tabular-metrics mt-0.5 block">
                  {overview.restDaySuggestion.metricsUsed.latestSorenessScore !== null
                    ? `${overview.restDaySuggestion.metricsUsed.latestSorenessScore} / 10`
                    : "Not logged"}
                </span>
              </div>
              <div className="rounded-xl bg-[#101510] border border-[#273027] p-3">
                <span className="text-[#9CA69A] block">Water Today</span>
                <span className="text-[#F5F7F2] font-bold tabular-metrics mt-0.5 block">
                  {overview.restDaySuggestion.metricsUsed.todayWaterMl} ml
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#9CA69A] flex items-center gap-1.5 pt-1">
              <Info className="w-3.5 h-3.5 text-[#A5FF43]" />
              {overview.restDaySuggestion.disclaimer}
            </p>
          </Card>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Check-in Form */}
          <Card className="lg:col-span-5 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#F5F7F2] flex items-center gap-2">
              <Moon className="w-5 h-5 text-[#A5FF43]" />
              Daily Check-In
            </h2>

            {savedMsg ? (
              <div className="p-3 rounded-xl bg-[#A5FF43]/10 border border-[#A5FF43]/30 text-xs text-[#A5FF43] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {savedMsg}
              </div>
            ) : null}

            <form onSubmit={handleSaveCheckIn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                  Date
                </label>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Sleep (Hours)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="24"
                    step="0.5"
                    value={sleepHours}
                    onChange={(e) => setSleepHours(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm tabular-metrics text-[#F5F7F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Sleep Quality (1–5)
                  </label>
                  <select
                    value={sleepQuality}
                    onChange={(e) => setSleepQuality(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                  >
                    {[1, 2, 3, 4, 5].map((q) => (
                      <option key={q} value={q}>
                        {q} / 5
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                  Energy Level
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {RECOVERY_ENERGY_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setEnergyLevel(lvl)}
                      className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                        energyLevel === lvl
                          ? "bg-[#A5FF43] border-[#A5FF43] text-[#080B08]"
                          : "bg-[#101510] border-[#273027] text-[#9CA69A]"
                      }`}
                    >
                      {RECOVERY_ENERGY_LABELS[lvl]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Soreness (1–10)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={sorenessScore}
                    onChange={(e) => setSorenessScore(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm tabular-metrics text-[#F5F7F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Stress (1–10)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={stressScore}
                    onChange={(e) => setStressScore(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm tabular-metrics text-[#F5F7F2]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Joint stiffness, travel fatigue, recovery routine..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                />
              </div>

              <Button type="submit" loading={saving} className="w-full">
                Save Recovery Check-In
              </Button>
            </form>
          </Card>

          {/* Recovery History */}
          <Card className="lg:col-span-7 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-[#F5F7F2]">
              Recovery History (Last 30 Days)
            </h2>
            {loading ? (
              <p className="text-xs text-[#9CA69A]">Loading check-ins...</p>
            ) : !overview?.logs.length ? (
              <div className="rounded-xl bg-[#101510] border border-dashed border-[#273027] p-6 text-xs text-[#9CA69A]">
                No recovery logs yet. Submit your first check-in to track sleep, soreness, and readiness over time.
              </div>
            ) : (
              <div className="space-y-3">
                {overview.logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl bg-[#101510] border border-[#273027] p-4 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#F5F7F2] tabular-metrics">
                          {log.logDate}
                        </span>
                        {log.energyLevel ? (
                          <Badge tone="accent">
                            {RECOVERY_ENERGY_LABELS[log.energyLevel]} Energy
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#9CA69A] tabular-metrics">
                        Sleep: {log.sleepHours ?? "—"}h (Quality {log.sleepQuality ?? "—"}/5) • Soreness:{" "}
                        {log.sorenessScore ?? "—"}/10 • Stress: {log.stressScore ?? "—"}/10
                      </p>
                      {log.notes ? (
                        <p className="text-xs text-[#F5F7F2]/90">{log.notes}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void welloraApi.recovery.deleteLog(log.id).then(loadRecovery)
                      }
                      className="p-1.5 text-[#9CA69A] hover:text-[#FF5C5C]"
                      title="Delete check-in"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
