"use client";

import {
  DIETARY_PREFERENCE_LABELS,
  EQUIPMENT_LABELS,
  EXPERIENCE_LEVEL_LABELS,
  FITNESS_GOAL_LABELS,
  WORKOUT_LOCATION_LABELS,
  updateUserSchema,
} from "@wellora/shared";
import { CheckCircle2, Save, Shield, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { ApiClientError, welloraApi } from "@/lib/api";

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    if (user) setName(user.name);
  }, [user]);

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSavedMsg("");

    const parsed = updateUserSchema.safeParse({ name });
    if (!parsed.success) {
      setError(parsed.error.flatten().fieldErrors.name?.[0] ?? "Invalid name");
      return;
    }

    setSaving(true);
    try {
      const res = await welloraApi.users.updateMe(parsed.data);
      setUser(res.user);
      setSavedMsg("Account profile updated.");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Failed to update account profile.");
      }
    } finally {
      setSaving(false);
    }
  }

  const profile = user?.fitnessProfile;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#273027] pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
              Identity & Calibration
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
              Profile & Targets
            </h1>
          </div>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#A5FF43] text-[#080B08] text-xs font-semibold hover:bg-[#C1FF76] transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Edit Training Preferences
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Account Info */}
          <Card className="lg:col-span-5 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#F5F7F2]">
                Account Information
              </h2>
              <Badge tone="accent">
                <Shield className="w-3 h-3" />
                {user?.role}
              </Badge>
            </div>

            {error ? (
              <div className="p-3 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-xs text-[#FF5C5C]">
                {error}
              </div>
            ) : null}

            {savedMsg ? (
              <div className="p-3 rounded-xl bg-[#A5FF43]/10 border border-[#A5FF43]/30 text-xs text-[#A5FF43] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {savedMsg}
              </div>
            ) : null}

            <form onSubmit={handleSaveAccount} className="space-y-4">
              <Input
                label="Display Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                label="Email Address"
                value={user?.email ?? ""}
                disabled
                hint="Authenticated session email"
              />
              <div className="pt-2 flex items-center justify-between text-xs text-[#9CA69A]">
                <span>Member Since</span>
                <span className="text-[#F5F7F2] font-medium">
                  {user?.createdAt
                    ? new Date(user.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : "—"}
                </span>
              </div>
              <Button type="submit" loading={saving} className="w-full">
                <Save className="w-4 h-4" />
                Save Account Name
              </Button>
            </form>
          </Card>

          {/* Fitness Profile & Calibrated Targets */}
          <Card className="lg:col-span-7 p-6 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#F5F7F2]">
                Fitness Blueprint
              </h2>
              <Badge tone={profile ? "accent" : "muted"}>
                {profile ? "Active" : "Not Configured"}
              </Badge>
            </div>

            {!profile ? (
              <div className="rounded-xl bg-[#101510] border border-dashed border-[#273027] p-6 text-center space-y-3">
                <p className="text-sm text-[#9CA69A]">
                  You have not completed onboarding yet.
                </p>
                <Link
                  href="/onboarding"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#A5FF43] text-[#080B08] text-xs font-semibold"
                >
                  Complete Onboarding
                </Link>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-[#101510] border border-[#273027] p-3.5">
                    <p className="text-xs text-[#9CA69A]">Daily Calories</p>
                    <p className="text-xl font-bold tabular-metrics text-[#A5FF43] mt-1">
                      {profile.dailyCalorieTarget} kcal
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#101510] border border-[#273027] p-3.5">
                    <p className="text-xs text-[#9CA69A]">Protein Target</p>
                    <p className="text-xl font-bold tabular-metrics text-[#F5F7F2] mt-1">
                      {profile.dailyProteinTargetG} g
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#101510] border border-[#273027] p-3.5">
                    <p className="text-xs text-[#9CA69A]">Hydration Target</p>
                    <p className="text-xl font-bold tabular-metrics text-[#F5F7F2] mt-1">
                      {profile.dailyWaterTargetMl} ml
                    </p>
                  </div>
                </div>

                <div className="space-y-4 text-sm">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#9CA69A] mb-2">
                      Goals & Level
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone="accent">
                        {EXPERIENCE_LEVEL_LABELS[profile.experienceLevel]}
                      </Badge>
                      {profile.fitnessGoals.map((g) => (
                        <Badge key={g}>{FITNESS_GOAL_LABELS[g]}</Badge>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl bg-[#101510] border border-[#273027] p-3">
                      <span className="text-[#9CA69A] block">Frequency</span>
                      <span className="text-[#F5F7F2] font-semibold mt-0.5 block">
                        {profile.workoutFrequencyPerWeek} days / week
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#101510] border border-[#273027] p-3">
                      <span className="text-[#9CA69A] block">Session Length</span>
                      <span className="text-[#F5F7F2] font-semibold mt-0.5 block">
                        {profile.workoutDurationMinutes} min
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#101510] border border-[#273027] p-3">
                      <span className="text-[#9CA69A] block">Location</span>
                      <span className="text-[#F5F7F2] font-semibold mt-0.5 block">
                        {WORKOUT_LOCATION_LABELS[profile.workoutLocation]}
                      </span>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#9CA69A] mb-2">
                      Equipment & Diet
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {profile.availableEquipment.map((eq) => (
                        <Badge key={eq} tone="muted">
                          {EQUIPMENT_LABELS[eq]}
                        </Badge>
                      ))}
                      {profile.dietaryPreferences.map((dp) => (
                        <Badge key={dp} tone="default">
                          {DIETARY_PREFERENCE_LABELS[dp]}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#9CA69A] mb-2">
                      Optional Measurements & Limitations
                    </p>
                    <p className="text-xs text-[#9CA69A]">
                      Height:{" "}
                      <span className="text-[#F5F7F2]">
                        {profile.heightCm ? `${profile.heightCm} cm` : "Skipped"}
                      </span>{" "}
                      • Weight:{" "}
                      <span className="text-[#F5F7F2]">
                        {profile.weightKg ? `${profile.weightKg} kg` : "Skipped"}
                      </span>{" "}
                      • Target:{" "}
                      <span className="text-[#F5F7F2]">
                        {profile.targetWeightKg
                          ? `${profile.targetWeightKg} kg`
                          : "Skipped"}
                      </span>
                    </p>
                    {profile.exerciseLimitations.length > 0 ||
                    profile.limitationNotes ? (
                      <p className="text-xs text-[#F5F7F2] mt-1.5">
                        Limitations:{" "}
                        {[
                          ...profile.exerciseLimitations,
                          profile.limitationNotes,
                        ]
                          .filter(Boolean)
                          .join(" — ")}
                      </p>
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
