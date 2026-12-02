"use client";

import type {
  AdaptiveRecommendationsRefreshDTO,
  ChatMessageDTO,
  ChatSessionDTO,
} from "@wellora/shared";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Dumbbell,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { welloraApi } from "@/lib/api";

const QUICK_PROMPTS = [
  "Explain how to perform a goblet squat",
  "How much protein and calories do I have left today?",
  "Give me a progress summary of my week",
  "Modify today's workout if my legs feel sore",
];

export default function CoachPage() {
  const [sessions, setSessions] = useState<ChatSessionDTO[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // AI Workout Generator state
  const [daysPerWeek, setDaysPerWeek] = useState("3");
  const [focusNotes, setFocusNotes] = useState("");
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [generatedPlan, setGeneratedPlan] = useState<{
    savedPlanId: string | null;
    title: string;
    rationale: string;
    safetyNotes: string[];
    providerUsed: string;
    daysCount: number;
  } | null>(null);

  // Adaptive Recommendations state
  const [refreshingRecs, setRefreshingRecs] = useState(false);
  const [recsResult, setRecsResult] =
    useState<AdaptiveRecommendationsRefreshDTO | null>(null);

  const loadSessions = useCallback(async () => {
    try {
      const res = await welloraApi.ai.listSessions();
      setSessions(res.sessions);
    } catch {
      // Initial empty list handled silently unless user sends message
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function selectSession(sessionId: string) {
    setError("");
    try {
      const res = await welloraApi.ai.getSession(sessionId);
      setActiveSessionId(res.session.id);
      setMessages(res.session.messages ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load chat session");
    }
  }

  async function handleSendMessage(textOverride?: string) {
    const content = (textOverride ?? input).trim();
    if (!content) return;
    setError("");
    setSending(true);
    try {
      const res = await welloraApi.ai.chat({
        sessionId: activeSessionId,
        message: content,
      });
      setActiveSessionId(res.sessionId);
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      if (!textOverride) setInput("");
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI Coach request failed");
    } finally {
      setSending(false);
    }
  }

  async function handleGeneratePlan(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setGeneratingPlan(true);
    try {
      const res = await welloraApi.ai.generateWorkoutPlan({
        daysPerWeek: Number(daysPerWeek) || 3,
        focusNotes: focusNotes.trim() || null,
        savePlan: true,
      });
      setGeneratedPlan({
        savedPlanId: res.savedPlanId,
        title: res.generatedPlan.title,
        rationale: res.generatedPlan.rationale,
        safetyNotes: res.generatedPlan.safetyNotes,
        providerUsed: res.generatedPlan.providerUsed,
        daysCount: res.generatedPlan.days.length,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate AI plan");
    } finally {
      setGeneratingPlan(false);
    }
  }

  async function handleRefreshRecommendations() {
    setError("");
    setRefreshingRecs(true);
    try {
      const res = await welloraApi.ai.refreshRecommendations();
      setRecsResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to refresh AI recommendations"
      );
    } finally {
      setRefreshingRecs(false);
    }
  }

  return (
    <AppShell requireOnboarding>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#273027] pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-1.5">
              FastAPI AI Engine
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
              AI Fitness Coach & Planner
            </h1>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setActiveSessionId(null);
              setMessages([]);
            }}
          >
            <MessageSquarePlus className="w-4 h-4" />
            New Conversation
          </Button>
        </div>

        {error ? (
          <div className="p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Chat Panel (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            {/* Session History Strip */}
            {sessions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {sessions.slice(0, 5).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void selectSession(s.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs truncate max-w-[200px] cursor-pointer ${
                      activeSessionId === s.id
                        ? "bg-[#A5FF43]/15 border-[#A5FF43] text-[#A5FF43]"
                        : "bg-[#151B15] border-[#273027] text-[#9CA69A] hover:text-[#F5F7F2]"
                    }`}
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            ) : null}

            <Card className="p-5 flex flex-col min-h-[460px] justify-between">
              <div className="space-y-4 overflow-y-auto max-h-[460px] pr-1">
                {messages.length === 0 ? (
                  <div className="py-10 text-center space-y-5">
                    <div className="w-12 h-12 rounded-2xl bg-[#101510] border border-[#273027] text-[#A5FF43] flex items-center justify-center mx-auto">
                      <Brain className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-[#F5F7F2]">
                        Context-Aware Performance Coaching
                      </h2>
                      <p className="text-xs text-[#9CA69A] max-w-md mx-auto mt-1">
                        Every message retrieves your real PostgreSQL Fitness Profile, weekly training load, nutrition logs, and recovery status through authenticated APIs.
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      {QUICK_PROMPTS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={sending}
                          onClick={() => void handleSendMessage(q)}
                          className="px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] hover:border-[#A5FF43]/40 text-xs text-[#F5F7F2] cursor-pointer"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-2xl p-4 ${
                        msg.role === "USER"
                          ? "bg-[#A5FF43]/12 border border-[#A5FF43]/30 ml-8"
                          : "bg-[#101510] border border-[#273027] mr-4 space-y-3"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A5FF43]">
                          {msg.role === "USER" ? "You" : "Wellora AI Coach"}
                        </span>
                        <div className="flex items-center gap-2">
                          {msg.intent ? (
                            <Badge tone="muted">{msg.intent.replace(/_/g, " ")}</Badge>
                          ) : null}
                          {msg.structuredPayload?.providerUsed ? (
                            <Badge tone="default">
                              {msg.structuredPayload.providerUsed}
                            </Badge>
                          ) : null}
                        </div>
                      </div>

                      <p className="text-sm text-[#F5F7F2] leading-relaxed whitespace-pre-line">
                        {msg.content}
                      </p>

                      {msg.structuredPayload?.safetyWarnings?.length ? (
                        <div className="p-2.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-xs text-[#FF5C5C] flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                          <span>{msg.structuredPayload.safetyWarnings.join(" ")}</span>
                        </div>
                      ) : null}

                      {msg.structuredPayload?.actionItems?.length ? (
                        <ul className="space-y-1 text-xs text-[#9CA69A]">
                          {msg.structuredPayload.actionItems.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#A5FF43] flex-shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {msg.structuredPayload?.suggestedExercises?.length ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.structuredPayload.suggestedExercises.map((ex) => (
                            <Badge key={ex.id} tone="accent">
                              {ex.name}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                }}
                className="mt-4 pt-4 border-t border-[#273027] flex gap-2"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about form cues, workout adjustments, protein targets, or weekly progress..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2] focus:outline-none focus:border-[#A5FF43]"
                />
                <Button type="submit" loading={sending} disabled={!input.trim()}>
                  <Send className="w-4 h-4" />
                  Send
                </Button>
              </form>
            </Card>
          </div>

          {/* Right Tools (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            {/* AI Workout Generator */}
            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Dumbbell className="w-5 h-5 text-[#A5FF43]" />
                <h2 className="text-lg font-semibold text-[#F5F7F2]">
                  AI Workout Generator
                </h2>
              </div>
              <p className="text-xs text-[#9CA69A]">
                Generates a safety-validated split using only verified PostgreSQL exercises compatible with your equipment and limitations.
              </p>

              <form onSubmit={handleGeneratePlan} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1">
                    Training Days / Week
                  </label>
                  <select
                    value={daysPerWeek}
                    onChange={(e) => setDaysPerWeek(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} days / week
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A] mb-1">
                    Focus Notes (Optional)
                  </label>
                  <input
                    value={focusNotes}
                    onChange={(e) => setFocusNotes(e.target.value)}
                    placeholder="e.g., upper body posture, core strength"
                    className="w-full px-3 py-2 rounded-xl bg-[#101510] border border-[#273027] text-sm text-[#F5F7F2]"
                  />
                </div>

                <Button type="submit" loading={generatingPlan} className="w-full">
                  <Sparkles className="w-4 h-4" />
                  Generate & Save AI Plan
                </Button>
              </form>

              {generatedPlan ? (
                <div className="rounded-xl bg-[#101510] border border-[#A5FF43]/35 p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[#A5FF43] font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    Saved: {generatedPlan.title}
                  </div>
                  <p className="text-[#9CA69A]">{generatedPlan.rationale}</p>
                  {generatedPlan.safetyNotes.map((n, i) => (
                    <p key={i} className="text-[#F5F7F2]">
                      • {n}
                    </p>
                  ))}
                  <Link
                    href="/workouts"
                    className="inline-block text-[#A5FF43] font-semibold pt-1"
                  >
                    Open Plan in Workout Studio →
                  </Link>
                </div>
              ) : null}
            </Card>

            {/* Adaptive Recommendations Engine */}
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#F5F7F2]">
                  Adaptive Insights
                </h2>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={refreshingRecs}
                  onClick={() => void handleRefreshRecommendations()}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </Button>
              </div>
              <p className="text-xs text-[#9CA69A]">
                Analyzes 7-day workouts, nutrition gaps, sleep, and soreness to update your dashboard insights.
              </p>

              {recsResult ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#F5F7F2] bg-[#101510] border border-[#273027] rounded-xl p-3">
                    {recsResult.progressSummary}
                  </p>
                  {recsResult.recommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-xl bg-[#101510] border border-[#273027] p-3"
                    >
                      <Badge tone="accent">{rec.category}</Badge>
                      <h3 className="text-xs font-semibold text-[#F5F7F2] mt-1.5">
                        {rec.title}
                      </h3>
                      <p className="text-xs text-[#9CA69A] mt-0.5">{rec.summary}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
