"use client";

import {
  MEAL_TYPES,
  MEAL_TYPE_LABELS,
  type FoodDTO,
  type MealSuggestionDTO,
  type MealType,
  type NutritionDailyOverviewDTO,
  type NutritionInterpretResultDTO,
} from "@wellora/shared";
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Utensils,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { welloraApi } from "@/lib/api";

export default function NutritionPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [overview, setOverview] = useState<NutritionDailyOverviewDTO | null>(null);
  const [foods, setFoods] = useState<FoodDTO[]>([]);
  const [foodSearch, setFoodSearch] = useState("");
  const [indianOnly, setIndianOnly] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Log food state
  const [mealType, setMealType] = useState<MealType>("LUNCH");
  const [selectedFood, setSelectedFood] = useState<FoodDTO | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [portionLabel, setPortionLabel] = useState("");
  const [isUncertainPortion, setIsUncertainPortion] = useState(false);
  const [confirmedEstimate, setConfirmedEstimate] = useState(false);

  // Custom estimated food toggle
  const [customMode, setCustomMode] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customPortion, setCustomPortion] = useState("1 bowl");
  const [customCalories, setCustomCalories] = useState("");
  const [customProtein, setCustomProtein] = useState("");
  const [customCarbs, setCustomCarbs] = useState("");
  const [customFat, setCustomFat] = useState("");

  // Water quick input
  const [customWaterMl, setCustomWaterMl] = useState("300");

  // AI Natural-Language Meal Interpreter
  const [aiDescription, setAiDescription] = useState("");
  const [aiResult, setAiResult] = useState<NutritionInterpretResultDTO | null>(null);
  const [aiConfirmed, setAiConfirmed] = useState(false);
  const [interpreting, setInterpreting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ovRes, foodRes] = await Promise.all([
        welloraApi.nutrition.overview(date),
        welloraApi.nutrition.foods({
          search: foodSearch || undefined,
          isIndian: indianOnly || undefined,
          limit: 50,
        }),
      ]);
      setOverview(ovRes);
      setFoods(foodRes.foods);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load nutrition data");
    } finally {
      setLoading(false);
    }
  }, [date, foodSearch, indianOnly]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleLogVerifiedFood(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFood) return;
    setError("");
    setBusy(true);
    try {
      await welloraApi.nutrition.createLog({
        logDate: date,
        mealType,
        items: [
          {
            foodId: selectedFood.id,
            quantity: Number(quantity) || 1,
            portionLabel: portionLabel.trim() || selectedFood.servingLabel,
            isEstimated: isUncertainPortion,
            confirmedByUser: isUncertainPortion ? confirmedEstimate : true,
          },
        ],
      });
      setSelectedFood(null);
      setQuantity("1");
      setPortionLabel("");
      setIsUncertainPortion(false);
      setConfirmedEstimate(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log meal");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogCustomFood(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await welloraApi.nutrition.createLog({
        logDate: date,
        mealType,
        items: [
          {
            customFoodName: customName.trim(),
            quantity: 1,
            portionLabel: customPortion.trim() || "1 serving",
            isEstimated: true,
            confirmedByUser: confirmedEstimate,
            calories: Number(customCalories),
            proteinG: Number(customProtein),
            carbsG: Number(customCarbs),
            fatG: Number(customFat),
          },
        ],
      });
      setCustomName("");
      setCustomCalories("");
      setCustomProtein("");
      setCustomCarbs("");
      setCustomFat("");
      setConfirmedEstimate(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save estimated meal");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogSuggestion(suggestion: MealSuggestionDTO) {
    setBusy(true);
    setError("");
    try {
      await welloraApi.nutrition.createLog({
        logDate: date,
        mealType: suggestion.mealType,
        items: suggestion.foods.map((f) => ({
          foodId: f.foodId,
          quantity: 1,
          portionLabel: f.servingLabel,
          isEstimated: false,
          confirmedByUser: true,
        })),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log suggestion");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddWater(amountMl: number) {
    setBusy(true);
    try {
      await welloraApi.nutrition.logWater({ amountMl });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log water");
    } finally {
      setBusy(false);
    }
  }

  async function handleInterpretMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!aiDescription.trim()) return;
    setError("");
    setInterpreting(true);
    setAiConfirmed(false);
    try {
      const res = await welloraApi.ai.interpretNutrition({
        description: aiDescription.trim(),
      });
      setAiResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to interpret meal description");
    } finally {
      setInterpreting(false);
    }
  }

  async function handleSaveInterpretedMeal() {
    if (!aiResult || aiResult.items.length === 0) return;
    setBusy(true);
    setError("");
    try {
      await welloraApi.nutrition.createLog({
        logDate: date,
        mealType,
        items: aiResult.items.map((item) => ({
          foodId: item.foodId,
          customFoodName: item.foodId ? null : item.name,
          quantity: item.quantity,
          portionLabel: item.portionLabel,
          isEstimated: item.isEstimated,
          confirmedByUser: item.needsConfirmation ? aiConfirmed : true,
          calories: item.foodId ? undefined : item.calories / item.quantity,
          proteinG: item.foodId ? undefined : item.proteinG / item.quantity,
          carbsG: item.foodId ? undefined : item.carbsG / item.quantity,
          fatG: item.foodId ? undefined : item.fatG / item.quantity,
        })),
      });
      setAiResult(null);
      setAiDescription("");
      setAiConfirmed(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save interpreted meal");
    } finally {
      setBusy(false);
    }
  }

  const qtyNum = Math.max(0.1, Number(quantity) || 1);

  return (
    <AppShell requireOnboarding>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#273027] pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
              Nutrition Intelligence
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
              Meals, Indian Staples & Hydration
            </h1>
          </div>
          <div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-[#151B15] border border-[#273027] text-sm text-[#F5F7F2]"
            />
          </div>
        </div>

        {error ? (
          <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
            {error}
          </div>
        ) : null}

        {/* Daily Macro & Water Overview */}
        {overview ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { label: "Calories", val: overview.totals.calories, target: overview.targets.calories, unit: "kcal" },
              { label: "Protein", val: overview.totals.proteinG, target: overview.targets.proteinG, unit: "g" },
              { label: "Carbs", val: overview.totals.carbsG, target: overview.targets.carbsG, unit: "g" },
              { label: "Fat", val: overview.totals.fatG, target: overview.targets.fatG, unit: "g" },
              { label: "Water", val: overview.waterConsumedMl, target: overview.targets.waterMl, unit: "ml" },
            ].map((m) => {
              const pct = Math.min(100, Math.round((m.val / Math.max(1, m.target)) * 100));
              return (
                <Card key={m.label} className="p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#9CA69A]">
                    {m.label}
                  </p>
                  <p className="text-xl font-bold tabular-metrics text-[#F5F7F2] mt-1">
                    {m.val}
                    <span className="text-xs font-normal text-[#9CA69A]">
                      {" "}
                      / {m.target} {m.unit}
                    </span>
                  </p>
                  <div className="h-1.5 rounded-full bg-[#101510] mt-2.5 overflow-hidden">
                    <div className="h-full bg-[#A5FF43]" style={{ width: `${pct}%` }} />
                  </div>
                </Card>
              );
            })}
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Food Database Search & Meal Logger */}
          <div className="lg:col-span-7 space-y-6">
            {/* AI Natural-Language Meal Interpreter */}
            <Card className="p-6 space-y-4 border-[#A5FF43]/25">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#F5F7F2] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#A5FF43]" />
                  AI Meal Interpreter (IFCT / USDA Lookup)
                </h2>
                <Badge tone="muted">Verify Before Save</Badge>
              </div>
              <form onSubmit={handleInterpretMeal} className="flex flex-col sm:flex-row gap-2">
                <input
                  value={aiDescription}
                  onChange={(e) => setAiDescription(e.target.value)}
                  placeholder="e.g., 2 rotis, 1 bowl dal, and 1 curd"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2] focus:outline-none focus:border-[#A5FF43]"
                />
                <Button type="submit" loading={interpreting} disabled={!aiDescription.trim()}>
                  Analyze Meal
                </Button>
              </form>

              {aiResult ? (
                <div className="rounded-xl bg-[#101510] border border-[#273027] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#F5F7F2]">
                      Parsed Items ({aiResult.items.length})
                    </span>
                    <span className="tabular-metrics font-bold text-[#A5FF43]">
                      {aiResult.totalCalories} kcal • {aiResult.totalProteinG}g P
                    </span>
                  </div>

                  <div className="space-y-2">
                    {aiResult.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between text-xs border-t border-[#273027] pt-2"
                      >
                        <div>
                          <span className="text-[#F5F7F2] font-medium">{item.name}</span>{" "}
                          <span className="text-[#9CA69A]">
                            ({item.quantity} × {item.portionLabel})
                          </span>
                          {item.isEstimated ? (
                            <Badge tone="muted" className="ml-2">
                              Estimated ({item.confidence})
                            </Badge>
                          ) : null}
                        </div>
                        <span className="tabular-metrics text-[#F5F7F2]">
                          {item.calories} kcal
                        </span>
                      </div>
                    ))}
                  </div>

                  {aiResult.clarifyingQuestion ? (
                    <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[#151B15] border border-[#273027] text-xs text-[#F5F7F2] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiConfirmed}
                        onChange={(e) => setAiConfirmed(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>{aiResult.clarifyingQuestion}</span>
                    </label>
                  ) : null}

                  <Button
                    type="button"
                    size="sm"
                    loading={busy}
                    disabled={Boolean(aiResult.clarifyingQuestion) && !aiConfirmed}
                    onClick={() => void handleSaveInterpretedMeal()}
                    className="w-full"
                  >
                    Save Interpreted Items to {MEAL_TYPE_LABELS[mealType]}
                  </Button>
                </div>
              ) : null}
            </Card>

            <Card className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#F5F7F2] flex items-center gap-2">
                  <Utensils className="w-5 h-5 text-[#A5FF43]" />
                  Log Meal
                </h2>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={!customMode ? "primary" : "secondary"}
                    onClick={() => {
                      setCustomMode(false);
                      setConfirmedEstimate(false);
                    }}
                  >
                    Verified DB Foods
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={customMode ? "primary" : "secondary"}
                    onClick={() => {
                      setCustomMode(true);
                      setConfirmedEstimate(false);
                    }}
                  >
                    Custom Estimate
                  </Button>
                </div>
              </div>

              {/* Meal Type Selector */}
              <div className="grid grid-cols-4 gap-2">
                {MEAL_TYPES.map((mt) => (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => setMealType(mt)}
                    className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      mealType === mt
                        ? "bg-[#A5FF43]/15 border-[#A5FF43] text-[#A5FF43]"
                        : "bg-[#101510] border-[#273027] text-[#9CA69A]"
                    }`}
                  >
                    {MEAL_TYPE_LABELS[mt]}
                  </button>
                ))}
              </div>

              {!customMode ? (
                <>
                  {/* Food Search */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#9CA69A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search roti, dal, paneer, poha, idli, dosa, curd, rice..."
                        value={foodSearch}
                        onChange={(e) => setFoodSearch(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2] focus:outline-none focus:border-[#A5FF43]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIndianOnly((v) => !v)}
                      className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                        indianOnly
                          ? "bg-[#A5FF43]/15 border-[#A5FF43] text-[#A5FF43]"
                          : "bg-[#101510] border-[#273027] text-[#9CA69A]"
                      }`}
                    >
                      Indian Staples {indianOnly ? "ON" : "ALL"}
                    </button>
                  </div>

                  {/* Food Catalog Results */}
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {foods.map((food) => {
                      const active = selectedFood?.id === food.id;
                      return (
                        <button
                          key={food.id}
                          type="button"
                          onClick={() => {
                            setSelectedFood(food);
                            setPortionLabel(food.servingLabel);
                            setQuantity("1");
                          }}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer ${
                            active
                              ? "bg-[#A5FF43]/12 border-[#A5FF43]"
                              : "bg-[#101510] border-[#273027] hover:border-[#A5FF43]/40"
                          }`}
                        >
                          <div>
                            <p className="text-sm font-medium text-[#F5F7F2]">
                              {food.name}
                            </p>
                            <p className="text-xs text-[#9CA69A]">
                              {food.servingLabel} • {food.source}
                            </p>
                          </div>
                          <div className="text-right tabular-metrics text-xs">
                            <p className="font-bold text-[#A5FF43]">
                              {food.calories} kcal
                            </p>
                            <p className="text-[#9CA69A]">
                              P {food.proteinG}g • C {food.carbsG}g • F {food.fatG}g
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Portion Logger */}
                  {selectedFood ? (
                    <form
                      onSubmit={handleLogVerifiedFood}
                      className="rounded-xl bg-[#101510] border border-[#A5FF43]/35 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#F5F7F2]">
                          {selectedFood.name}
                        </span>
                        <span className="text-xs font-bold text-[#A5FF43] tabular-metrics">
                          {Math.round(selectedFood.calories * qtyNum)} kcal •{" "}
                          {Math.round(selectedFood.proteinG * qtyNum * 10) / 10}g P
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] uppercase text-[#9CA69A] mb-1">
                            Servings / Quantity
                          </label>
                          <input
                            type="number"
                            min="0.25"
                            max="20"
                            step="0.25"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#151B15] border border-[#273027] text-sm text-[#F5F7F2]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] uppercase text-[#9CA69A] mb-1">
                            Portion Label
                          </label>
                          <input
                            value={portionLabel}
                            onChange={(e) => setPortionLabel(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#151B15] border border-[#273027] text-sm text-[#F5F7F2]"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-xs text-[#9CA69A] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isUncertainPortion}
                          onChange={(e) => {
                            setIsUncertainPortion(e.target.checked);
                            if (!e.target.checked) setConfirmedEstimate(false);
                          }}
                        />
                        Mark portion as approximate / estimated
                      </label>

                      {isUncertainPortion ? (
                        <label className="flex items-start gap-2 p-2.5 rounded-lg bg-[#151B15] border border-[#273027] text-xs text-[#F5F7F2] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmedEstimate}
                            onChange={(e) => setConfirmedEstimate(e.target.checked)}
                            className="mt-0.5"
                          />
                          <span>
                            I confirm this estimated portion ({quantity} × {portionLabel}) before saving.
                          </span>
                        </label>
                      ) : null}

                      <Button
                        type="submit"
                        loading={busy}
                        disabled={isUncertainPortion && !confirmedEstimate}
                        className="w-full"
                      >
                        <Plus className="w-4 h-4" />
                        Add to {MEAL_TYPE_LABELS[mealType]}
                      </Button>
                    </form>
                  ) : null}
                </>
              ) : (
                /* Custom Estimated Entry Form */
                <form onSubmit={handleLogCustomFood} className="space-y-4">
                  <div className="p-3 rounded-xl bg-[#101510] border border-[#273027] flex items-start gap-2.5 text-xs text-[#9CA69A]">
                    <AlertTriangle className="w-4 h-4 text-[#A5FF43] flex-shrink-0 mt-0.5" />
                    <span>
                      Custom entries are flagged as <strong className="text-[#F5F7F2]">Estimated</strong> and require your explicit confirmation before saving.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      required
                      placeholder="Food description (e.g., Home Aloo Paratha)"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                    />
                    <input
                      required
                      placeholder="Portion (e.g., 1 piece)"
                      value={customPortion}
                      onChange={(e) => setCustomPortion(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <input
                      required
                      type="number"
                      min="0"
                      placeholder="Calories"
                      value={customCalories}
                      onChange={(e) => setCustomCalories(e.target.value)}
                      className="px-3 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.1"
                      placeholder="Protein (g)"
                      value={customProtein}
                      onChange={(e) => setCustomProtein(e.target.value)}
                      className="px-3 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.1"
                      placeholder="Carbs (g)"
                      value={customCarbs}
                      onChange={(e) => setCustomCarbs(e.target.value)}
                      className="px-3 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.1"
                      placeholder="Fat (g)"
                      value={customFat}
                      onChange={(e) => setCustomFat(e.target.value)}
                      className="px-3 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[#F5F7F2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmedEstimate}
                      onChange={(e) => setConfirmedEstimate(e.target.checked)}
                    />
                    I confirm these estimated nutrition values and portion size before saving.
                  </label>

                  <Button
                    type="submit"
                    loading={busy}
                    disabled={!confirmedEstimate || !customName.trim()}
                    className="w-full"
                  >
                    Save Estimated Meal
                  </Button>
                </form>
              )}
            </Card>

            {/* Logged Meals Today */}
            <Card className="p-6 space-y-4">
              <h2 className="text-lg font-semibold text-[#F5F7F2]">
                Meals Logged ({date})
              </h2>
              {loading ? (
                <p className="text-xs text-[#9CA69A]">Loading meals...</p>
              ) : !overview || overview.logs.length === 0 ? (
                <p className="text-xs text-[#9CA69A]">
                  No meals logged for {date} yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {overview.logs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-[#101510] border border-[#273027] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <Badge tone="accent">{MEAL_TYPE_LABELS[log.mealType]}</Badge>
                        <button
                          type="button"
                          onClick={() =>
                            void welloraApi.nutrition.deleteLog(log.id).then(loadData)
                          }
                          className="text-[#9CA69A] hover:text-[#FF5C5C]"
                          title="Delete meal"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {log.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between text-xs pt-1"
                        >
                          <div>
                            <span className="text-[#F5F7F2] font-medium">
                              {item.foodNameSnapshot}
                            </span>{" "}
                            <span className="text-[#9CA69A]">
                              ({item.quantity} × {item.portionLabel})
                            </span>
                            {item.isEstimated ? (
                              <Badge tone="muted" className="ml-2">
                                Estimated
                              </Badge>
                            ) : null}
                          </div>
                          <span className="tabular-metrics text-[#A5FF43] font-semibold">
                            {item.caloriesSnapshot} kcal • {item.proteinSnapshotG}g P
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Right: Water Tracking & Meal Suggestions */}
          <div className="lg:col-span-5 space-y-6">
            <Card className="p-6 space-y-4">
              <h2 className="text-lg font-semibold text-[#F5F7F2] flex items-center gap-2">
                <Droplets className="w-5 h-5 text-[#A5FF43]" />
                Hydration Tracker
              </h2>
              <div className="flex flex-wrap gap-2">
                {[250, 500, 750].map((ml) => (
                  <Button
                    key={ml}
                    size="sm"
                    variant="secondary"
                    loading={busy}
                    onClick={() => void handleAddWater(ml)}
                  >
                    + {ml} ml
                  </Button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={50}
                  max={4000}
                  value={customWaterMl}
                  onChange={(e) => setCustomWaterMl(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                />
                <Button
                  size="sm"
                  loading={busy}
                  onClick={() => void handleAddWater(Number(customWaterMl) || 250)}
                >
                  Log Water
                </Button>
              </div>

              {overview?.waterLogs.length ? (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-[#273027]">
                  {overview.waterLogs.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between text-xs text-[#9CA69A]"
                    >
                      <span className="tabular-metrics text-[#F5F7F2]">
                        {w.amountMl} ml •{" "}
                        {new Date(w.loggedAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void welloraApi.nutrition.deleteWater(w.id).then(loadData)
                        }
                        className="hover:text-[#FF5C5C]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </Card>

            <Card className="p-6 space-y-4">
              <h2 className="text-lg font-semibold text-[#F5F7F2] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#A5FF43]" />
                Preference-Matched Suggestions
              </h2>
              {!overview?.suggestions.length ? (
                <p className="text-xs text-[#9CA69A]">
                  No suggestions available right now.
                </p>
              ) : (
                <div className="space-y-3">
                  {overview.suggestions.map((sug) => (
                    <div
                      key={sug.title}
                      className="rounded-xl bg-[#101510] border border-[#273027] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="accent">{MEAL_TYPE_LABELS[sug.mealType]}</Badge>
                        <span className="text-xs font-bold tabular-metrics text-[#F5F7F2]">
                          {sug.totalCalories} kcal • {sug.totalProteinG}g P
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#F5F7F2]">
                        {sug.title}
                      </h3>
                      <p className="text-xs text-[#9CA69A]">{sug.reason}</p>
                      <ul className="text-xs text-[#F5F7F2] space-y-0.5">
                        {sug.foods.map((f) => (
                          <li key={f.foodId}>
                            • {f.name} ({f.servingLabel})
                          </li>
                        ))}
                      </ul>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy}
                        onClick={() => void handleLogSuggestion(sug)}
                        className="w-full"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Log This Meal
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
