"use client";

import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { OnboardingForm } from "@/components/onboarding/OnboardingForm";
import { useAuth } from "@/context/AuthContext";

export default function OnboardingPage() {
  const { user } = useAuth();
  const router = useRouter();

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43] mb-2">
            Athlete Calibration
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#F5F7F2]">
            {user?.onboardingCompleted
              ? "Update Training & Nutrition Setup"
              : "Configure Your Performance Blueprint"}
          </h1>
          <p className="text-sm text-[#9CA69A] mt-1.5">
            Every preference here persists to your PostgreSQL Fitness Profile and powers your dashboard targets.
          </p>
        </div>

        <OnboardingForm
          initialProfile={user?.fitnessProfile ?? null}
          onCompleted={() => router.push("/dashboard")}
        />
      </div>
    </AppShell>
  );
}
