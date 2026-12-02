"use client";

import {
  EQUIPMENT_LABELS,
  EXERCISE_CATEGORIES,
  type EquipmentOption,
  type ExerciseDTO,
  type PersonalRecordDTO,
  type PlannedExerciseDTO,
  type WorkoutDayDTO,
  type WorkoutPlanDTO,
  type WorkoutSessionDTO,
} from "@wellora/shared";
import {
  ArrowLeftRight,
  Calendar,
  Dumbbell,
  History,
  Library,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { SessionRunner } from "@/components/workouts/SessionRunner";
import { welloraApi } from "@/lib/api";

type StudioTab = "plans" | "session" | "library" | "history";

export default function WorkoutsPage() {
  const [tab, setTab] = useState<StudioTab>("plans");
  const [plans, setPlans] = useState<WorkoutPlanDTO[]>([]);
  const [exercises, setExercises] = useState<ExerciseDTO[]>([]);
  const [sessions, setSessions] = useState<WorkoutSessionDTO[]>([]);
  const [records, setRecords] = useState<PersonalRecordDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Active live session state
  const [activeSession, setActiveSession] = useState<WorkoutSessionDTO | null>(null);
  const [activeDayContext, setActiveDayContext] = useState<WorkoutDayDTO | null>(null);

  // Library search/filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [equipmentFilter, setEquipmentFilter] = useState("");
  const [detailExercise, setDetailExercise] = useState<{
    exercise: ExerciseDTO;
    substitutions: ExerciseDTO[];
  } | null>(null);

  // Substitution modal for planned exercise
  const [subTarget, setSubTarget] = useState<PlannedExerciseDTO | null>(null);
  const [subChoices, setSubChoices] = useState<ExerciseDTO[]>([]);

  // Create custom plan modal
  const [showCreatePlan, setShowCreatePlan] = useState(false);
  const [newPlanTitle, setNewPlanTitle] = useState("");
  const [newDayTitle, setNewDayTitle] = useState("Full Body Session");
  const [selectedExIds, setSelectedExIds] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [plansRes, exRes, sessRes, recRes] = await Promise.all([
        welloraApi.workouts.listPlans(),
        welloraApi.exercises.list({ limit: 100 }),
        welloraApi.workouts.listSessions(),
        welloraApi.workouts.records(),
      ]);
      setPlans(plansRes.plans);
      setExercises(exRes.exercises);
      setSessions(sessRes.sessions);
      setRecords(recRes.records);

      const inProgress = sessRes.sessions.find((s) => s.status === "IN_PROGRESS");
      if (inProgress) {
        setActiveSession(inProgress);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Workout Studio");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredExercises = exercises.filter((ex) => {
    const matchesSearch =
      !search ||
      ex.name.toLowerCase().includes(search.toLowerCase()) ||
      ex.primaryMuscle.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = !categoryFilter || ex.category === categoryFilter;
    const matchesEquipment = !equipmentFilter || ex.equipment === equipmentFilter;
    return matchesSearch && matchesCategory && matchesEquipment;
  });

  async function handleGenerateStarterPlan() {
    setBusy(true);
    setError("");
    try {
      await welloraApi.workouts.createStarterPlan();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate starter plan");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCustomPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!newPlanTitle.trim() || selectedExIds.length === 0) return;
    setBusy(true);
    setError("");
    try {
      await welloraApi.workouts.createPlan({
        title: newPlanTitle.trim(),
        daysPerWeek: 1,
        isActive: true,
        days: [
          {
            dayNumber: 1,
            title: newDayTitle.trim() || "Day 1",
            estimatedMinutes: 45,
            isRestDay: false,
            plannedExercises: selectedExIds.map((exId, idx) => ({
              exerciseId: exId,
              orderIndex: idx,
              targetSets: 3,
              targetReps: "8-12",
              restSeconds: 60,
            })),
          },
        ],
      });
      setNewPlanTitle("");
      setSelectedExIds([]);
      setShowCreatePlan(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create workout plan");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePlan(planId: string) {
    setBusy(true);
    try {
      await welloraApi.workouts.deletePlan(planId);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete plan");
    } finally {
      setBusy(false);
    }
  }

  async function handleSetActivePlan(planId: string) {
    setBusy(true);
    try {
      await welloraApi.workouts.updatePlan(planId, { isActive: true });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to activate plan");
    } finally {
      setBusy(false);
    }
  }

  async function openSubstituteModal(pe: PlannedExerciseDTO) {
    setSubTarget(pe);
    try {
      const detail = await welloraApi.exercises.detail(pe.exerciseId);
      setSubChoices(detail.substitutions);
    } catch {
      setSubChoices(exercises.filter((ex) => ex.id !== pe.exerciseId).slice(0, 6));
    }
  }

  async function handleSubstituteExercise(newExerciseId: string) {
    if (!subTarget) return;
    setBusy(true);
    try {
      await welloraApi.workouts.substitutePlannedExercise(subTarget.id, {
        newExerciseId,
      });
      setSubTarget(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to substitute exercise");
    } finally {
      setBusy(false);
    }
  }

  async function handleStartSession(title: string, planId?: string, day?: WorkoutDayDTO) {
    setBusy(true);
    setError("");
    try {
      const res = await welloraApi.workouts.startSession({
        title,
        workoutPlanId: planId ?? null,
        workoutDayId: day?.id ?? null,
      });
      setActiveSession(res.session);
      setActiveDayContext(day ?? null);
      setTab("session");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start session");
    } finally {
      setBusy(false);
    }
  }

  async function openExerciseDetail(id: string) {
    try {
      const data = await welloraApi.exercises.detail(id);
      setDetailExercise(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load exercise details");
    }
  }

  const activePlan = plans.find((p) => p.isActive) ?? plans[0] ?? null;

  return (
    <AppShell requireOnboarding>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#273027] pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
              Smart Workout Studio
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
              Training Plans & Execution
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={busy}
              onClick={() => handleStartSession("Freeform Training Session")}
            >
              <Play className="w-3.5 h-3.5" />
              Quick Freeform Session
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={() => void handleGenerateStarterPlan()}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Auto-Build Starter Plan
            </Button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "plans", label: "Plans & Calendar", icon: Calendar },
            {
              id: "session",
              label: activeSession ? "Live Session (Active)" : "Session Runner",
              icon: Play,
            },
            { id: "library", label: `Exercise Library (${exercises.length})`, icon: Library },
            { id: "history", label: `History & PRs (${records.length})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as StudioTab)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#A5FF43] text-[#080B08] border-[#A5FF43] font-semibold"
                    : "bg-[#151B15] text-[#9CA69A] border-[#273027] hover:text-[#F5F7F2]"
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {error ? (
          <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <Card className="p-8 text-center text-sm text-[#9CA69A]">
            Loading Workout Studio from PostgreSQL...
          </Card>
        ) : null}

        {/* TAB 1: PLANS & CALENDAR */}
        {!loading && tab === "plans" ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#F5F7F2]">
                Your Workout Plans ({plans.length})
              </h2>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowCreatePlan(true)}
              >
                <Plus className="w-4 h-4" />
                Create Custom Plan
              </Button>
            </div>

            {plans.length === 0 ? (
              <Card className="p-8 text-center space-y-4">
                <Dumbbell className="w-8 h-8 text-[#A5FF43] mx-auto" />
                <div>
                  <h3 className="text-lg font-semibold text-[#F5F7F2]">
                    No Workout Plans Yet
                  </h3>
                  <p className="text-xs text-[#9CA69A] max-w-md mx-auto mt-1">
                    Generate a starter split calibrated to your onboarding equipment and schedule, or build a custom plan from the exercise library.
                  </p>
                </div>
                <div className="flex justify-center gap-3">
                  <Button onClick={() => void handleGenerateStarterPlan()} loading={busy}>
                    Auto-Build Starter Plan
                  </Button>
                  <Button variant="secondary" onClick={() => setShowCreatePlan(true)}>
                    Create Custom Plan
                  </Button>
                </div>
              </Card>
            ) : (
              <>
                {/* Plan Selector Pills */}
                <div className="flex flex-wrap gap-2">
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs ${
                        p.isActive
                          ? "bg-[#A5FF43]/12 border-[#A5FF43] text-[#F5F7F2]"
                          : "bg-[#151B15] border-[#273027] text-[#9CA69A]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleSetActivePlan(p.id)}
                        className="font-semibold cursor-pointer"
                      >
                        {p.title}
                      </button>
                      {p.isActive ? <Badge tone="accent">Active</Badge> : null}
                      <button
                        type="button"
                        onClick={() => void handleDeletePlan(p.id)}
                        className="text-[#9CA69A] hover:text-[#FF5C5C] cursor-pointer"
                        title="Delete plan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Weekly Split Calendar Grid */}
                {activePlan ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activePlan.days.map((day) => (
                      <Card key={day.id} className="p-5 flex flex-col justify-between space-y-4">
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <Badge tone="accent">Day {day.dayNumber}</Badge>
                            <span className="text-xs text-[#9CA69A] tabular-metrics">
                              {day.estimatedMinutes} min
                            </span>
                          </div>
                          <h3 className="text-base font-semibold text-[#F5F7F2]">
                            {day.title}
                          </h3>
                          {day.focusArea ? (
                            <p className="text-xs text-[#9CA69A] mt-0.5">
                              {day.focusArea}
                            </p>
                          ) : null}

                          <div className="mt-4 space-y-2">
                            {day.plannedExercises.map((pe) => (
                              <div
                                key={pe.id}
                                className="rounded-xl bg-[#101510] border border-[#273027] p-3 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => void openExerciseDetail(pe.exerciseId)}
                                    className="text-xs font-semibold text-[#F5F7F2] hover:text-[#A5FF43] truncate block text-left cursor-pointer"
                                  >
                                    {pe.exercise.name}
                                  </button>
                                  <p className="text-[11px] text-[#9CA69A] tabular-metrics">
                                    {pe.targetSets} × {pe.targetReps} • {pe.restSeconds}s rest
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void openSubstituteModal(pe)}
                                  className="p-1.5 rounded-lg bg-[#151B15] text-[#9CA69A] hover:text-[#A5FF43] cursor-pointer"
                                  title="Substitute exercise"
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>

                        {!day.isRestDay ? (
                          <Button
                            size="sm"
                            loading={busy}
                            onClick={() =>
                              void handleStartSession(
                                `${activePlan.title} — ${day.title}`,
                                activePlan.id,
                                day
                              )
                            }
                            className="w-full"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Start Day {day.dayNumber}
                          </Button>
                        ) : null}
                      </Card>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {/* TAB 2: SESSION RUNNER */}
        {!loading && tab === "session" ? (
          activeSession ? (
            <SessionRunner
              session={activeSession}
              dayContext={activeDayContext}
              allExercises={exercises}
              onSessionUpdated={setActiveSession}
              onSessionFinished={() => {
                setActiveSession(null);
                setActiveDayContext(null);
                setTab("history");
                void loadAll();
              }}
            />
          ) : (
            <Card className="p-8 text-center space-y-4">
              <Play className="w-8 h-8 text-[#A5FF43] mx-auto" />
              <h3 className="text-lg font-semibold text-[#F5F7F2]">
                No Active Workout Session
              </h3>
              <p className="text-xs text-[#9CA69A]">
                Start a planned day from Plans & Calendar or launch a quick freeform workout session.
              </p>
              <Button onClick={() => void handleStartSession("Freeform Training Session")}>
                Start Freeform Session
              </Button>
            </Card>
          )
        ) : null}

        {/* TAB 3: EXERCISE LIBRARY */}
        {!loading && tab === "library" ? (
          <div className="space-y-5">
            <Card className="p-4 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#9CA69A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search exercises or muscle groups..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2] focus:outline-none focus:border-[#A5FF43]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
              >
                <option value="">All Categories</option>
                {EXERCISE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={equipmentFilter}
                onChange={(e) => setEquipmentFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
              >
                <option value="">All Equipment</option>
                {Object.keys(EQUIPMENT_LABELS).map((eq) => (
                  <option key={eq} value={eq}>
                    {EQUIPMENT_LABELS[eq as EquipmentOption]}
                  </option>
                ))}
              </select>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredExercises.map((ex) => (
                <Card key={ex.id} className="p-5 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <Badge tone="accent">{ex.category}</Badge>
                      <span className="text-[11px] uppercase tracking-wider text-[#9CA69A]">
                        {ex.difficulty}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[#F5F7F2]">
                      {ex.name}
                    </h3>
                    <p className="text-xs text-[#9CA69A] mt-1">
                      Target: {ex.primaryMuscle} •{" "}
                      {EQUIPMENT_LABELS[ex.equipment as EquipmentOption] ?? ex.equipment}
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void openExerciseDetail(ex.id)}
                  >
                    View Instructions & Swaps
                  </Button>
                </Card>
              ))}
            </div>
          </div>
        ) : null}

        {/* TAB 4: HISTORY & PERSONAL RECORDS */}
        {!loading && tab === "history" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-7 p-6">
              <h2 className="text-lg font-semibold text-[#F5F7F2] mb-4">
                Completed & Recent Sessions
              </h2>
              {sessions.length === 0 ? (
                <p className="text-xs text-[#9CA69A]">
                  No workout sessions logged yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl bg-[#101510] border border-[#273027] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#F5F7F2]">
                          {s.title}
                        </h3>
                        <Badge tone={s.status === "COMPLETED" ? "accent" : "muted"}>
                          {s.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#9CA69A] mt-1 tabular-metrics">
                        {new Date(s.startedAt).toLocaleDateString()} •{" "}
                        {s.durationMinutes ?? 0} min • {s.caloriesBurned ?? 0} kcal •{" "}
                        {s.setLogs.length} sets logged
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="lg:col-span-5 p-6">
              <div className="flex items-center gap-2 mb-4">
                <Trophy className="w-5 h-5 text-[#A5FF43]" />
                <h2 className="text-lg font-semibold text-[#F5F7F2]">
                  Personal Records
                </h2>
              </div>
              {records.length === 0 ? (
                <p className="text-xs text-[#9CA69A]">
                  Complete a workout with logged sets to establish your PR baseline.
                </p>
              ) : (
                <div className="space-y-3">
                  {records.map((rec) => (
                    <div
                      key={rec.exerciseId}
                      className="rounded-xl bg-[#101510] border border-[#273027] p-3.5 flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#F5F7F2]">
                          {rec.exerciseName}
                        </p>
                        <p className="text-xs text-[#9CA69A]">{rec.primaryMuscle}</p>
                      </div>
                      <div className="text-right tabular-metrics">
                        <p className="text-sm font-bold text-[#A5FF43]">
                          {rec.maxWeightKg ? `${rec.maxWeightKg} kg` : "Bodyweight"} × {rec.bestReps}
                        </p>
                        {rec.estimatedOneRepMaxKg ? (
                          <p className="text-[11px] text-[#9CA69A]">
                            Est. 1RM: {rec.estimatedOneRepMaxKg} kg
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        ) : null}
      </div>

      {/* Exercise Detail Modal */}
      {detailExercise ? (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setDetailExercise(null)}
        >
          <Card
            className="max-w-xl w-full p-6 max-h-[85vh] overflow-y-auto space-y-5"
          >
            <div className="flex items-start justify-between gap-4" onClick={(e) => e.stopPropagation()}>
              <div>
                <Badge tone="accent">{detailExercise.exercise.category}</Badge>
                <h3 className="text-xl font-bold text-[#F5F7F2] mt-2">
                  {detailExercise.exercise.name}
                </h3>
                <p className="text-xs text-[#9CA69A] mt-1">
                  {detailExercise.exercise.primaryMuscle} •{" "}
                  {detailExercise.exercise.secondaryMuscles.join(", ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailExercise(null)}
                className="p-1.5 text-[#9CA69A] hover:text-[#F5F7F2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#9CA69A]">
                Execution Steps
              </h4>
              <ol className="list-decimal list-inside space-y-1.5 text-sm text-[#F5F7F2]">
                {detailExercise.exercise.instructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#9CA69A]">
                Coaching Cues
              </h4>
              <div className="flex flex-wrap gap-2">
                {detailExercise.exercise.cues.map((cue) => (
                  <Badge key={cue}>{cue}</Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#9CA69A]">
                Recommended Substitutions
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {detailExercise.substitutions.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl bg-[#101510] border border-[#273027] p-3 text-xs"
                  >
                    <p className="font-semibold text-[#F5F7F2]">{sub.name}</p>
                    <p className="text-[#9CA69A]">{sub.equipment}</p>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Substitute Planned Exercise Modal */}
      {subTarget ? (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setSubTarget(null)}
        >
          <div onClick={(e) => e.stopPropagation()} className="max-w-md w-full">
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#F5F7F2]">
                  Swap {subTarget.exercise.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setSubTarget(null)}
                  className="p-1 text-[#9CA69A] hover:text-[#F5F7F2]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-[#9CA69A]">
                Choose an alternative targeting {subTarget.exercise.primaryMuscle}. Past workout logs remain untouched.
              </p>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {subChoices.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSubstituteExercise(ex.id)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] hover:border-[#A5FF43] transition-colors cursor-pointer"
                  >
                    <p className="text-sm font-medium text-[#F5F7F2]">{ex.name}</p>
                    <p className="text-xs text-[#9CA69A]">
                      {ex.primaryMuscle} • {ex.equipment}
                    </p>
                  </button>
                ))}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {/* Create Custom Plan Modal */}
      {showCreatePlan ? (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowCreatePlan(false)}
        >
          <div onClick={(e) => e.stopPropagation()} className="max-w-lg w-full">
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#F5F7F2]">
                  Create Custom Workout Plan
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreatePlan(false)}
                  className="p-1 text-[#9CA69A] hover:text-[#F5F7F2]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateCustomPlan} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Plan Title
                  </label>
                  <input
                    required
                    value={newPlanTitle}
                    onChange={(e) => setNewPlanTitle(e.target.value)}
                    placeholder="e.g., Hypertrophy Focus"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Day 1 Title
                  </label>
                  <input
                    required
                    value={newDayTitle}
                    onChange={(e) => setNewDayTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Select Exercises ({selectedExIds.length} selected)
                  </label>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {exercises.map((ex) => {
                      const checked = selectedExIds.includes(ex.id);
                      return (
                        <label
                          key={ex.id}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#101510] border border-[#273027] text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedExIds((prev) =>
                                checked
                                  ? prev.filter((id) => id !== ex.id)
                                  : [...prev, ex.id]
                              )
                            }
                          />
                          <span className="text-[#F5F7F2] font-medium">{ex.name}</span>
                          <span className="text-[#9CA69A] ml-auto">{ex.primaryMuscle}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <Button
                  type="submit"
                  loading={busy}
                  disabled={!newPlanTitle.trim() || selectedExIds.length === 0}
                  className="w-full"
                >
                  Save Plan
                </Button>
              </form>
            </Card>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
