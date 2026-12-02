"use client";

import {
  BIOLOGICAL_SEX_OPTIONS,
  DIETARY_PREFERENCES,
  DIETARY_PREFERENCE_LABELS,
  EQUIPMENT_LABELS,
  EQUIPMENT_OPTIONS,
  EXPERIENCE_LEVELS,
  EXPERIENCE_LEVEL_LABELS,
  FITNESS_GOALS,
  FITNESS_GOAL_LABELS,
  WORKOUT_LOCATIONS,
  WORKOUT_LOCATION_LABELS,
  onboardingSchema,
  type BiologicalSex,
  type DietaryPreference,
  type EquipmentOption,
  type ExperienceLevel,
  type FitnessGoal,
  type FitnessProfileDTO,
  type WorkoutLocation,
} from "@wellora/shared";
import { ArrowLeft, ArrowRight, Check, SkipForward } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ApiClientError, welloraApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

const COMMON_LIMITATIONS = [
  "Knee discomfort",
  "Lower back sensitivity",
  "Shoulder mobility",
  "Wrist strain",
  "Ankle instability",
];

interface OnboardingFormProps {
  initialProfile: FitnessProfileDTO | null;
  onCompleted: () => void;
}

export function OnboardingForm({
  initialProfile,
  onCompleted,
}: OnboardingFormProps) {
  const { setUser } = useAuth();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [fitnessGoals, setFitnessGoals] = useState<FitnessGoal[]>(
    initialProfile?.fitnessGoals ?? ["GENERAL_FITNESS"]
  );
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    initialProfile?.experienceLevel ?? "BEGINNER"
  );
  const [workoutFrequencyPerWeek, setWorkoutFrequencyPerWeek] = useState<number>(
    initialProfile?.workoutFrequencyPerWeek ?? 3
  );
  const [workoutDurationMinutes, setWorkoutDurationMinutes] = useState<number>(
    initialProfile?.workoutDurationMinutes ?? 45
  );
  const [workoutLocation, setWorkoutLocation] = useState<WorkoutLocation>(
    initialProfile?.workoutLocation ?? "HOME"
  );
  const [availableEquipment, setAvailableEquipment] = useState<EquipmentOption[]>(
    initialProfile?.availableEquipment ?? ["BODYWEIGHT"]
  );
  const [dietaryPreferences, setDietaryPreferences] = useState<DietaryPreference[]>(
    initialProfile?.dietaryPreferences ?? ["NONE"]
  );

  // Optional fields
  const [age, setAge] = useState<string>(
    initialProfile?.age ? String(initialProfile.age) : ""
  );
  const [sex, setSex] = useState<BiologicalSex | "">(
    initialProfile?.sex ?? ""
  );
  const [heightCm, setHeightCm] = useState<string>(
    initialProfile?.heightCm ? String(initialProfile.heightCm) : ""
  );
  const [weightKg, setWeightKg] = useState<string>(
    initialProfile?.weightKg ? String(initialProfile.weightKg) : ""
  );
  const [targetWeightKg, setTargetWeightKg] = useState<string>(
    initialProfile?.targetWeightKg ? String(initialProfile.targetWeightKg) : ""
  );
  const [exerciseLimitations, setExerciseLimitations] = useState<string[]>(
    initialProfile?.exerciseLimitations ?? []
  );
  const [limitationNotes, setLimitationNotes] = useState<string>(
    initialProfile?.limitationNotes ?? ""
  );

  function toggleArrayItem<T extends string>(
    list: T[],
    item: T,
    setter: (next: T[]) => void,
    max?: number
  ) {
    if (list.includes(item)) {
      if (list.length > 1) {
        setter(list.filter((v) => v !== item));
      } else {
        setter([]);
      }
      return;
    }
    if (max && list.length >= max) return;
    setter([...list, item]);
  }

  function validateCurrentStep(): boolean {
    setError("");
    if (step === 1 && fitnessGoals.length === 0) {
      setError("Select at least one fitness goal to continue.");
      return false;
    }
    if (step === 2 && availableEquipment.length === 0) {
      setError("Select at least one equipment option (or Bodyweight Only).");
      return false;
    }
    return true;
  }

  async function submitProfile(skipOptional: boolean) {
    setError("");

    const payloadCandidate = {
      fitnessGoals,
      experienceLevel,
      workoutFrequencyPerWeek,
      workoutDurationMinutes,
      availableEquipment,
      workoutLocation,
      dietaryPreferences:
        dietaryPreferences.length > 0 ? dietaryPreferences : (["NONE"] as DietaryPreference[]),
      age: skipOptional || age.trim() === "" ? null : Number(age),
      sex: skipOptional || sex === "" ? null : sex,
      heightCm: skipOptional || heightCm.trim() === "" ? null : Number(heightCm),
      weightKg: skipOptional || weightKg.trim() === "" ? null : Number(weightKg),
      targetWeightKg:
        skipOptional || targetWeightKg.trim() === ""
          ? null
          : Number(targetWeightKg),
      exerciseLimitations: skipOptional ? [] : exerciseLimitations,
      limitationNotes:
        skipOptional || limitationNotes.trim() === ""
          ? null
          : limitationNotes.trim(),
    };

    const parsed = onboardingSchema.safeParse(payloadCandidate);
    if (!parsed.success) {
      const flat = parsed.error.flatten();
      const firstFieldError = Object.values(flat.fieldErrors).flat()[0];
      setError(firstFieldError || "Please verify your inputs.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await welloraApi.onboarding.save(parsed.data);
      setUser(result.user);
      onCompleted();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Failed to save fitness profile. Please retry.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const totalSteps = 4;

  return (
    <Card className="p-6 sm:p-8">
      {/* Progress Bar */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-3">
          <span>
            Step {step} of {totalSteps}
          </span>
          <span className="text-[#A5FF43]">
            {step === 1
              ? "Goals & Experience"
              : step === 2
                ? "Schedule & Equipment"
                : step === 3
                  ? "Nutrition Profile"
                  : "Optional Biometrics & Safety"}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#101510] overflow-hidden border border-[#273027]">
          <div
            className="h-full bg-[#A5FF43] transition-all duration-200"
            style={{ width: `${(step / totalSteps) * 100}%` }}
          />
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-6 p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]"
        >
          {error}
        </div>
      ) : null}

      {/* Step 1: Goals & Level */}
      {step === 1 ? (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-[#F5F7F2] mb-1">
              Primary Fitness Goals
            </h2>
            <p className="text-xs text-[#9CA69A] mb-3">
              Select up to 4 priorities for your training plan.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {FITNESS_GOALS.map((goal) => {
                const selected = fitnessGoals.includes(goal);
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() =>
                      toggleArrayItem(fitnessGoals, goal, setFitnessGoals, 4)
                    }
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                      selected
                        ? "bg-[#A5FF43]/12 border-[#A5FF43] text-[#F5F7F2]"
                        : "bg-[#101510] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                    }`}
                  >
                    <span>{FITNESS_GOAL_LABELS[goal]}</span>
                    {selected ? <Check className="w-4 h-4 text-[#A5FF43]" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-[#F5F7F2] mb-1">
              Training Experience Level
            </h2>
            <p className="text-xs text-[#9CA69A] mb-3">
              Determines starting exercise complexity and progression rate.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {EXPERIENCE_LEVELS.map((level) => {
                const selected = experienceLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setExperienceLevel(level)}
                    className={`px-4 py-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                      selected
                        ? "bg-[#A5FF43] border-[#A5FF43] text-[#080B08]"
                        : "bg-[#101510] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                    }`}
                  >
                    {EXPERIENCE_LEVEL_LABELS[level]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Step 2: Schedule, Location, Equipment */}
      {step === 2 ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-2.5">
                Weekly Frequency ({workoutFrequencyPerWeek} days / week)
              </label>
              <div className="grid grid-cols-7 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setWorkoutFrequencyPerWeek(day)}
                    className={`py-2.5 rounded-lg border text-sm font-bold tabular-metrics cursor-pointer ${
                      workoutFrequencyPerWeek === day
                        ? "bg-[#A5FF43] border-[#A5FF43] text-[#080B08]"
                        : "bg-[#101510] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-2.5">
                Session Duration ({workoutDurationMinutes} min)
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[20, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setWorkoutDurationMinutes(mins)}
                    className={`py-2.5 rounded-lg border text-sm font-bold tabular-metrics cursor-pointer ${
                      workoutDurationMinutes === mins
                        ? "bg-[#A5FF43] border-[#A5FF43] text-[#080B08]"
                        : "bg-[#101510] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#9CA69A] mb-2.5">
              Primary Workout Location
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {WORKOUT_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setWorkoutLocation(loc)}
                  className={`px-3 py-3 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    workoutLocation === loc
                      ? "bg-[#A5FF43]/12 border-[#A5FF43] text-[#F5F7F2]"
                      : "bg-[#101510] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                  }`}
                >
                  {WORKOUT_LOCATION_LABELS[loc]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#9CA69A] mb-2.5">
              Available Equipment
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const selected = availableEquipment.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() =>
                      toggleArrayItem(
                        availableEquipment,
                        eq,
                        setAvailableEquipment
                      )
                    }
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                      selected
                        ? "bg-[#A5FF43]/12 border-[#A5FF43] text-[#F5F7F2]"
                        : "bg-[#101510] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                    }`}
                  >
                    <span>{EQUIPMENT_LABELS[eq]}</span>
                    {selected ? <Check className="w-3.5 h-3.5 text-[#A5FF43]" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Step 3: Dietary Preferences */}
      {step === 3 ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-[#F5F7F2] mb-1">
              Dietary Preferences
            </h2>
            <p className="text-xs text-[#9CA69A] mb-4">
              Used to calibrate nutrition suggestions and Indian/regional meal compatibility.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DIETARY_PREFERENCES.map((pref) => {
                const selected = dietaryPreferences.includes(pref);
                return (
                  <button
                    key={pref}
                    type="button"
                    onClick={() =>
                      toggleArrayItem(
                        dietaryPreferences,
                        pref,
                        setDietaryPreferences
                      )
                    }
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-medium cursor-pointer ${
                      selected
                        ? "bg-[#A5FF43]/12 border-[#A5FF43] text-[#F5F7F2]"
                        : "bg-[#101510] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                    }`}
                  >
                    <span>{DIETARY_PREFERENCE_LABELS[pref]}</span>
                    {selected ? <Check className="w-4 h-4 text-[#A5FF43]" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Step 4: Optional Measurements & Limitations */}
      {step === 4 ? (
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-[#F5F7F2] mb-1">
              Physical Measurements & Limitations (Optional)
            </h2>
            <p className="text-xs text-[#9CA69A]">
              Improves calorie/hydration baseline accuracy. You may skip these fields and update them anytime from Profile.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Age"
              type="number"
              min={13}
              max={120}
              placeholder="e.g., 26"
              value={age}
              onChange={(e) => setAge(e.target.value)}
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A]">
                Biological Sex (Optional)
              </label>
              <select
                value={sex}
                onChange={(e) => setSex(e.target.value as BiologicalSex | "")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2] focus:outline-none focus:border-[#A5FF43]"
              >
                <option value="">Prefer to skip</option>
                {BIOLOGICAL_SEX_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Height (cm)"
              type="number"
              min={80}
              max={260}
              placeholder="e.g., 175"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
            />
            <Input
              label="Current Weight (kg)"
              type="number"
              min={25}
              max={350}
              step="0.1"
              placeholder="e.g., 72.5"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
            />
            <Input
              label="Target Weight (kg)"
              type="number"
              min={25}
              max={350}
              step="0.1"
              placeholder="e.g., 70"
              value={targetWeightKg}
              onChange={(e) => setTargetWeightKg(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-2">
              Movement Limitations (Optional)
            </label>
            <div className="flex flex-wrap gap-2 mb-3">
              {COMMON_LIMITATIONS.map((lim) => {
                const selected = exerciseLimitations.includes(lim);
                return (
                  <button
                    key={lim}
                    type="button"
                    onClick={() =>
                      setExerciseLimitations((prev) =>
                        prev.includes(lim)
                          ? prev.filter((item) => item !== lim)
                          : [...prev, lim]
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      selected
                        ? "bg-[#A5FF43]/12 border-[#A5FF43] text-[#F5F7F2]"
                        : "bg-[#101510] border-[#273027] text-[#9CA69A]"
                    }`}
                  >
                    {lim}
                  </button>
                );
              })}
            </div>
            <textarea
              rows={2}
              value={limitationNotes}
              onChange={(e) => setLimitationNotes(e.target.value)}
              placeholder="Any extra context for exercise selection (optional)..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2] placeholder-[#9CA69A]/50 focus:outline-none focus:border-[#A5FF43]"
            />
          </div>
        </div>
      ) : null}

      {/* Footer Controls */}
      <div className="mt-8 pt-6 border-t border-[#273027] flex flex-wrap items-center justify-between gap-3">
        <div>
          {step > 1 ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setError("");
                setStep((s) => s - 1);
              }}
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {step === totalSteps ? (
            <>
              <Button
                type="button"
                variant="secondary"
                loading={submitting}
                onClick={() => void submitProfile(true)}
              >
                <SkipForward className="w-4 h-4" />
                Skip Optional & Finish
              </Button>
              <Button
                type="button"
                loading={submitting}
                onClick={() => void submitProfile(false)}
              >
                <Check className="w-4 h-4" />
                Save Profile
              </Button>
            </>
          ) : (
            <Button
              type="button"
              onClick={() => {
                if (validateCurrentStep()) {
                  setStep((s) => s + 1);
                }
              }}
            >
              Next Step
              <ArrowRight className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
