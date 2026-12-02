"use client";

import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Brain,
  Camera,
  Dumbbell,
  ShieldCheck,
  Utensils,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";

const pillars = [
  {
    icon: Brain,
    title: "AI Performance Coach",
    description:
      "Context-aware training recommendations, adaptive splits, and safety-validated coaching.",
  },
  {
    icon: Utensils,
    title: "AI Nutrition Intelligence",
    description:
      "Verified calorie & macro tracking with native Indian home-style food support and confirmation flows.",
  },
  {
    icon: Camera,
    title: "Vision Form Analysis",
    description:
      "Local-first MediaPipe pose landmarker tracking joint angles, movement phases, and rep quality.",
  },
  {
    icon: Activity,
    title: "Connected Analytics",
    description:
      "Every workout set, hydration log, and recovery check-in unified in real PostgreSQL telemetry.",
  },
];

export default function LandingPage() {
  const { user, loading } = useAuth();

  return (
    <div className="min-h-screen bg-[#080B08] text-[#F5F7F2] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#273027] bg-[#101510]/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#A5FF43] text-[#080B08] flex items-center justify-center">
              <Zap className="w-4 h-4 stroke-[2.5]" />
            </div>
            <span className="text-sm font-bold tracking-wider uppercase">
              WELLORA <span className="text-[#A5FF43]">2.0</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            {!loading && user ? (
              <Link
                href={user.onboardingCompleted ? "/dashboard" : "/onboarding"}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#A5FF43] text-[#080B08] text-sm font-semibold hover:bg-[#C1FF76] transition-colors"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-4 py-2 rounded-xl text-sm font-medium text-[#9CA69A] hover:text-[#F5F7F2] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#A5FF43] text-[#080B08] text-sm font-semibold hover:bg-[#C1FF76] transition-colors"
                >
                  Start Free
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-28">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="max-w-3xl"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#151B15] border border-[#273027] text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-6">
              <ShieldCheck className="w-3.5 h-3.5" />
              AI-First Fitness & Performance Ecosystem
            </div>

            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-[#F5F7F2] leading-[1.08] mb-5">
              Your Body.{" "}
              <span className="text-[#A5FF43]">Your Potential.</span>
            </h1>

            <p className="text-lg sm:text-xl text-[#9CA69A] leading-relaxed mb-8 max-w-2xl">
              Train Smarter. Eat Better. Recover Stronger. Wellora 2.0 unifies
              personalized programming, nutrition intelligence, and pose-aware
              form feedback into one precision athletic system.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <Link
                href={user ? "/dashboard" : "/register"}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#A5FF43] text-[#080B08] text-sm font-bold tracking-wide hover:bg-[#C1FF76] transition-colors"
              >
                <Dumbbell className="w-4 h-4" />
                {user ? "Go to Command Center" : "Build Your Profile"}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#151B15] border border-[#273027] text-sm font-semibold text-[#F5F7F2] hover:border-[#A5FF43]/40 transition-colors"
              >
                Sign In to Existing Account
              </Link>
            </div>
          </motion.div>

          {/* Pillars Grid */}
          <div className="mt-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="bg-[#151B15] border border-[#273027] rounded-2xl p-6 hover:border-[#A5FF43]/35 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#101510] border border-[#273027] text-[#A5FF43] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-semibold text-[#F5F7F2] mb-2">
                    {pillar.title}
                  </h2>
                  <p className="text-sm text-[#9CA69A] leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#273027] bg-[#101510] py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#9CA69A]">
          <span>WELLORA 2.0 — Train Smarter. Eat Better. Recover Stronger.</span>
          <span>PostgreSQL + Cookie JWT + TypeScript Architecture</span>
        </div>
      </footer>
    </div>
  );
}
