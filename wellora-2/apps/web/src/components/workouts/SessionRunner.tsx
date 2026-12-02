"use client";

import type { ExerciseDTO, WorkoutDayDTO, WorkoutSessionDTO } from "@wellora/shared";
import {
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Trophy,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { welloraApi } from "@/lib/api";

interface SessionRunnerProps {
  session: WorkoutSessionDTO;
  dayContext: WorkoutDayDTO | null;
  allExercises: ExerciseDTO[];
  onSessionUpdated: (session: WorkoutSessionDTO) => void;
  onSessionFinished: () => void;
}

export function SessionRunner({
  session,
  dayContext,
  allExercises,
  onSessionUpdated,
  onSessionFinished,
}: SessionRunnerProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restSec, setRestSec] = useState(0);
  const [restRunning, setRestRunning] = useState(false);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(
    dayContext?.plannedExercises[0]?.exerciseId ?? allExercises[0]?.id ?? ""
  );
  const [setNumber, setSetNumber] = useState(1);
  const [reps, setReps] = useState(10);
  const [weightKg, setWeightKg] = useState("");
  const [rpe, setRpe] = useState("8");
  const [caloriesBurned, setCaloriesBurned] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Workout stopwatch
  useEffect(() => {
    const startMs = new Date(session.startedAt).getTime();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [session.startedAt]);

  // Rest countdown timer
  useEffect(() => {
    if (!restRunning) return;
    const id = setInterval(() => {
      setRestSec((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [restRunning]);

  // Auto-increment next set number for selected exercise
  useEffect(() => {
    const countForExercise = session.setLogs.filter(
      (s) => s.exerciseId === selectedExerciseId
    ).length;
    setSetNumber(countForExercise + 1);
  }, [selectedExerciseId, session.setLogs]);

  function formatDuration(totalSec: number) {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function startRest(seconds: number) {
    setRestSec(seconds);
    setRestRunning(true);
  }

  async function handleLogSet(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedExerciseId) return;
    setError("");
    setBusy(true);
    try {
      const res = await welloraApi.workouts.logSet(session.id, {
        exerciseId: selectedExerciseId,
        setNumber,
        repsCompleted: reps,
        weightKg: weightKg.trim() ? Number(weightKg) : null,
        rpe: rpe.trim() ? Number(rpe) : null,
      });

      const existingIdx = session.setLogs.findIndex((s) => s.id === res.setLog.id);
      const nextLogs =
        existingIdx >= 0
          ? session.setLogs.map((s) => (s.id === res.setLog.id ? res.setLog : s))
          : [...session.setLogs, res.setLog];

      onSessionUpdated({ ...session, setLogs: nextLogs });

      const plannedTarget = dayContext?.plannedExercises.find(
        (pe) => pe.exerciseId === selectedExerciseId
      );
      startRest(plannedTarget?.restSeconds ?? 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log set");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSet(setId: string) {
    try {
      await welloraApi.workouts.deleteSet(session.id, setId);
      onSessionUpdated({
        ...session,
        setLogs: session.setLogs.filter((s) => s.id !== setId),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove set");
    }
  }

  async function handleComplete(status: "COMPLETED" | "ABANDONED") {
    setBusy(true);
    setError("");
    try {
      await welloraApi.workouts.completeSession(session.id, {
        status,
        durationMinutes: Math.max(1, Math.round(elapsedSec / 60)),
        caloriesBurned: caloriesBurned.trim() ? Number(caloriesBurned) : null,
        notes: notes.trim() || null,
      });
      onSessionFinished();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to finish session");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Live Session Banner */}
      <Card className="p-6 border-[#A5FF43]/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <Badge tone="accent">Session In Progress</Badge>
            <h2 className="text-2xl font-bold text-[#F5F7F2] mt-2">
              {session.title}
            </h2>
            <p className="text-xs text-[#9CA69A] mt-1">
              Logged sets persist immediately to PostgreSQL with automatic PR detection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-xl bg-[#101510] border border-[#273027] px-4 py-2.5">
              <span className="text-[10px] uppercase tracking-wider text-[#9CA69A] block">
                Elapsed Time
              </span>
              <span className="text-xl font-bold tabular-metrics text-[#A5FF43] flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                {formatDuration(elapsedSec)}
              </span>
            </div>

            <div className="rounded-xl bg-[#101510] border border-[#273027] px-4 py-2.5">
              <span className="text-[10px] uppercase tracking-wider text-[#9CA69A] block">
                Rest Timer
              </span>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold tabular-metrics text-[#F5F7F2] flex items-center gap-1.5">
                  <Timer className="w-4 h-4 text-[#A5FF43]" />
                  {formatDuration(restSec)}
                </span>
                <button
                  type="button"
                  onClick={() => setRestRunning((r) => !r)}
                  className="p-1 rounded bg-[#151B15] text-[#9CA69A] hover:text-[#F5F7F2]"
                  title="Pause/Resume Rest Timer"
                >
                  {restRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRestRunning(false);
                    setRestSec(0);
                  }}
                  className="p-1 rounded bg-[#151B15] text-[#9CA69A] hover:text-[#F5F7F2]"
                  title="Reset Rest Timer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#9CA69A]">Quick Rest:</span>
          {[45, 60, 90, 120].map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => startRest(sec)}
              className="px-2.5 py-1 rounded-lg bg-[#101510] border border-[#273027] hover:border-[#A5FF43]/40 text-xs font-medium tabular-metrics text-[#F5F7F2] cursor-pointer"
            >
              {sec}s
            </button>
          ))}
        </div>
      </Card>

      {error ? (
        <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Planned Exercises + Set Logger */}
        <div className="lg:col-span-7 space-y-6">
          {dayContext?.plannedExercises.length ? (
            <Card className="p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#9CA69A] mb-3">
                Planned Targets (Click to Select)
              </h3>
              <div className="space-y-2">
                {dayContext.plannedExercises.map((pe) => {
                  const doneCount = session.setLogs.filter(
                    (s) => s.exerciseId === pe.exerciseId
                  ).length;
                  const active = selectedExerciseId === pe.exerciseId;
                  return (
                    <button
                      key={pe.id}
                      type="button"
                      onClick={() => setSelectedExerciseId(pe.exerciseId)}
                      className={`w-full text-left px-4 py-3 rounded-xl border transition-colors flex items-center justify-between cursor-pointer ${
                        active
                          ? "bg-[#A5FF43]/12 border-[#A5FF43] text-[#F5F7F2]"
                          : "bg-[#101510] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#F5F7F2]">
                          {pe.exercise.name}
                        </p>
                        <p className="text-xs text-[#9CA69A] tabular-metrics">
                          Target: {pe.targetSets} sets × {pe.targetReps} • Rest {pe.restSeconds}s
                        </p>
                      </div>
                      <Badge tone={doneCount >= pe.targetSets ? "accent" : "muted"}>
                        {doneCount}/{pe.targetSets} sets
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </Card>
          ) : null}

          <Card className="p-6">
            <h3 className="text-lg font-semibold text-[#F5F7F2] mb-4">
              Log Completed Set
            </h3>
            <form onSubmit={handleLogSet} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                  Exercise
                </label>
                <select
                  value={selectedExerciseId}
                  onChange={(e) => setSelectedExerciseId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2] focus:outline-none focus:border-[#A5FF43]"
                >
                  {allExercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} ({ex.primaryMuscle})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Set #
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={setNumber}
                    onChange={(e) => setSetNumber(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm tabular-metrics text-[#F5F7F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Reps
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={reps}
                    onChange={(e) => setReps(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm tabular-metrics text-[#F5F7F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="BW"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm tabular-metrics text-[#F5F7F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                    RPE (1–10)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    step="0.5"
                    value={rpe}
                    onChange={(e) => setRpe(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm tabular-metrics text-[#F5F7F2]"
                  />
                </div>
              </div>

              <Button type="submit" loading={busy} className="w-full">
                <Plus className="w-4 h-4" />
                Save Set & Start Rest Timer
              </Button>
            </form>
          </Card>
        </div>

        {/* Right: Logged Sets & Finish */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-[#F5F7F2] mb-4">
              Completed Sets ({session.setLogs.length})
            </h3>
            {session.setLogs.length === 0 ? (
              <p className="text-xs text-[#9CA69A]">
                No sets logged yet. Save your first set on the left.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {session.setLogs.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl bg-[#101510] border border-[#273027] px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#F5F7F2]">
                          {s.exerciseName}
                        </span>
                        {s.isPersonalRecord ? (
                          <Badge tone="accent">
                            <Trophy className="w-3 h-3" />
                            PR
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#9CA69A] tabular-metrics mt-0.5">
                        Set {s.setNumber}: {s.repsCompleted} reps
                        {s.weightKg ? ` @ ${s.weightKg} kg` : " (Bodyweight)"}
                        {s.rpe ? ` • RPE ${s.rpe}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSet(s.id)}
                      className="p-1.5 text-[#9CA69A] hover:text-[#FF5C5C]"
                      title="Delete set"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-6 space-y-4">
            <h3 className="text-lg font-semibold text-[#F5F7F2]">
              Complete Workout
            </h3>
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                  Calories Burned (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Auto-calculated if left blank"
                  value={caloriesBurned}
                  onChange={(e) => setCaloriesBurned(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1.5">
                  Session Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="How did strength, energy, or form feel?"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                loading={busy}
                onClick={() => void handleComplete("COMPLETED")}
                className="flex-1"
              >
                <CheckCircle2 className="w-4 h-4" />
                Finish & Save
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={busy}
                onClick={() => void handleComplete("ABANDONED")}
              >
                Abandon
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
