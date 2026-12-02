"use client";

import type { AdminOverviewDTO } from "@wellora/shared";
import {
  Activity,
  AlertTriangle,
  Database,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { useAuth } from "@/context/AuthContext";
import { welloraApi } from "@/lib/api";

export default function AdminPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null);
  const [usersList, setUsersList] = useState<
    Array<{
      id: string;
      name: string;
      email: string;
      role: "USER" | "ADMIN";
      isActive: boolean;
      onboardingCompleted: boolean;
      createdAt: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Create Food quick form
  const [foodName, setFoodName] = useState("");
  const [foodSlug, setFoodSlug] = useState("");
  const [foodCal, setFoodCal] = useState("150");
  const [foodPro, setFoodPro] = useState("6");

  // Create Exercise quick form
  const [exName, setExName] = useState("");
  const [exSlug, setExSlug] = useState("");
  const [exMuscle, setExMuscle] = useState("Core");

  const loadAdmin = useCallback(async () => {
    if (user?.role !== "ADMIN") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [ov, us] = await Promise.all([
        welloraApi.admin.overview(),
        welloraApi.admin.listUsers(),
      ]);
      setOverview(ov);
      setUsersList(us.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin console");
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  async function toggleUserActive(userId: string, currentActive: boolean) {
    setBusy(true);
    setError("");
    try {
      await welloraApi.admin.updateUser(userId, { isActive: !currentActive });
      await loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddFood(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await welloraApi.admin.createFood({
        name: foodName.trim(),
        slug: foodSlug.trim(),
        cuisine: "Indian",
        category: "Custom Admin",
        servingLabel: "1 serving (100g)",
        servingGrams: 100,
        calories: Number(foodCal) || 100,
        proteinG: Number(foodPro) || 5,
        carbsG: 15,
        fatG: 3,
        isIndian: true,
        source: "ADMIN_VERIFIED",
      });
      setFoodName("");
      setFoodSlug("");
      await loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create food");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddExercise(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await welloraApi.admin.createExercise({
        name: exName.trim(),
        slug: exSlug.trim(),
        category: "STRENGTH",
        primaryMuscle: exMuscle,
        secondaryMuscles: [],
        equipment: "BODYWEIGHT",
        difficulty: "BEGINNER",
        instructions: ["Perform controlled movement with full range of motion."],
        cues: ["Brace core"],
      });
      setExName("");
      setExSlug("");
      await loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create exercise");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      {user?.role !== "ADMIN" ? (
        <Card className="p-8 text-center space-y-3 border-[#FF5C5C]/40">
          <ShieldAlert className="w-10 h-10 text-[#FF5C5C] mx-auto" />
          <h1 className="text-xl font-bold text-[#F5F7F2]">
            Administrator Access Required
          </h1>
          <p className="text-sm text-[#9CA69A]">
            This console is restricted to owner/admin roles enforced by backend RBAC middleware.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="border-b border-[#273027] pb-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
              Owner Administration
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
              Admin Dashboard & Audit Console
            </h1>
          </div>

          {error ? (
            <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
              {error}
            </div>
          ) : null}

          {loading || !overview ? (
            <Card className="p-8 text-center text-sm text-[#9CA69A]">
              Loading platform telemetry...
            </Card>
          ) : (
            <>
              {/* Platform & AI KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-5">
                  <span className="text-xs uppercase text-[#9CA69A] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#A5FF43]" />
                    Users (Active)
                  </span>
                  <p className="text-3xl font-bold tabular-metrics text-[#F5F7F2] mt-1">
                    {overview.totals.users}{" "}
                    <span className="text-sm text-[#A5FF43]">
                      ({overview.totals.activeUsers})
                    </span>
                  </p>
                </Card>
                <Card className="p-5">
                  <span className="text-xs uppercase text-[#9CA69A] flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-[#A5FF43]" />
                    Catalog Items
                  </span>
                  <p className="text-3xl font-bold tabular-metrics text-[#F5F7F2] mt-1">
                    {overview.totals.exercises + overview.totals.foods}
                  </p>
                  <span className="text-xs text-[#9CA69A]">
                    {overview.totals.exercises} exercises • {overview.totals.foods} foods
                  </span>
                </Card>
                <Card className="p-5">
                  <span className="text-xs uppercase text-[#9CA69A] flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#A5FF43]" />
                    AI Usage
                  </span>
                  <p className="text-3xl font-bold tabular-metrics text-[#F5F7F2] mt-1">
                    {overview.aiUsage.totalMessages} msgs
                  </p>
                  <span className="text-xs text-[#9CA69A] tabular-metrics">
                    {overview.aiUsage.totalTokensUsed} tokens • {overview.aiUsage.avgLatencyMs}ms avg
                  </span>
                </Card>
                <Card className="p-5">
                  <span className="text-xs uppercase text-[#9CA69A] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#FF5C5C]" />
                    Captured Errors
                  </span>
                  <p className="text-3xl font-bold tabular-metrics text-[#F5F7F2] mt-1">
                    {overview.recentErrors.length}
                  </p>
                  <span className="text-xs text-[#9CA69A]">Recent HTTP 4xx/5xx events</span>
                </Card>
              </div>

              {/* User Management & Catalog Tools */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-7 p-6 space-y-4">
                  <h2 className="text-lg font-semibold text-[#F5F7F2]">
                    User Management
                  </h2>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {usersList.map((u) => (
                      <div
                        key={u.id}
                        className="rounded-xl bg-[#101510] border border-[#273027] p-3.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#F5F7F2]">
                            {u.name} <Badge tone="muted">{u.role}</Badge>
                          </p>
                          <p className="text-xs text-[#9CA69A]">{u.email}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={u.isActive ? "accent" : "error"}>
                            {u.isActive ? "Active" : "Suspended"}
                          </Badge>
                          {u.id !== user.id ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busy}
                              onClick={() => void toggleUserActive(u.id, u.isActive)}
                            >
                              {u.isActive ? "Suspend" : "Activate"}
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                <div className="lg:col-span-5 space-y-6">
                  <Card className="p-6 space-y-3">
                    <h2 className="text-base font-semibold text-[#F5F7F2]">
                      Add Verified Food
                    </h2>
                    <form onSubmit={handleAddFood} className="space-y-2.5">
                      <input
                        required
                        placeholder="Food name (e.g., Besan Chilla)"
                        value={foodName}
                        onChange={(e) => setFoodName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-xs text-[#F5F7F2]"
                      />
                      <input
                        required
                        placeholder="slug (e.g., besan-chilla)"
                        value={foodSlug}
                        onChange={(e) => setFoodSlug(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-xs text-[#F5F7F2]"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          placeholder="Calories"
                          value={foodCal}
                          onChange={(e) => setFoodCal(e.target.value)}
                          className="px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-xs text-[#F5F7F2]"
                        />
                        <input
                          type="number"
                          placeholder="Protein (g)"
                          value={foodPro}
                          onChange={(e) => setFoodPro(e.target.value)}
                          className="px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-xs text-[#F5F7F2]"
                        />
                      </div>
                      <Button type="submit" size="sm" loading={busy} className="w-full">
                        Add Food
                      </Button>
                    </form>
                  </Card>

                  <Card className="p-6 space-y-3">
                    <h2 className="text-base font-semibold text-[#F5F7F2]">
                      Add Exercise
                    </h2>
                    <form onSubmit={handleAddExercise} className="space-y-2.5">
                      <input
                        required
                        placeholder="Exercise name"
                        value={exName}
                        onChange={(e) => setExName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-xs text-[#F5F7F2]"
                      />
                      <input
                        required
                        placeholder="slug (e.g., hollow-body-hold)"
                        value={exSlug}
                        onChange={(e) => setExSlug(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-xs text-[#F5F7F2]"
                      />
                      <input
                        required
                        placeholder="Primary muscle"
                        value={exMuscle}
                        onChange={(e) => setExMuscle(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-xs text-[#F5F7F2]"
                      />
                      <Button type="submit" size="sm" loading={busy} className="w-full">
                        Add Exercise
                      </Button>
                    </form>
                  </Card>
                </div>
              </div>

              {/* Error Telemetry & Audit Logs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="p-6 space-y-3">
                  <h2 className="text-lg font-semibold text-[#F5F7F2]">
                    Error Telemetry
                  </h2>
                  {overview.recentErrors.length === 0 ? (
                    <p className="text-xs text-[#9CA69A]">
                      Zero runtime API errors recorded in current server process.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {overview.recentErrors.map((err) => (
                        <div
                          key={err.id}
                          className="rounded-xl bg-[#101510] border border-[#273027] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between text-[#FF5C5C] font-semibold">
                            <span>
                              {err.statusCode} {err.code}
                            </span>
                            <span>{err.method} {err.path}</span>
                          </div>
                          <p className="text-[#9CA69A] mt-1">{err.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card className="p-6 space-y-3">
                  <h2 className="text-lg font-semibold text-[#F5F7F2]">
                    Administrative Audit Logs
                  </h2>
                  {overview.auditLogs.length === 0 ? (
                    <p className="text-xs text-[#9CA69A]">
                      No administrative mutations recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {overview.auditLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-xl bg-[#101510] border border-[#273027] p-3 text-xs flex items-center justify-between"
                        >
                          <div>
                            <p className="font-semibold text-[#F5F7F2]">
                              {log.action} ({log.entityType})
                            </p>
                            <p className="text-[#9CA69A]">{log.actorEmail}</p>
                          </div>
                          <span className="text-[#9CA69A]">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
