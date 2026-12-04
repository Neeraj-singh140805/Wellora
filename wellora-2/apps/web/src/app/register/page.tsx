"use client";

import { registerSchema } from "@wellora/shared";
import { ArrowRight, CheckCircle2, Circle, UserPlus, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { ApiClientError } from "@/lib/api";

export default function RegisterPage() {
  const { user, loading: authLoading, register } = useAuth();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    router.prefetch("/onboarding");
    if (!authLoading && user) {
      router.replace(user.onboardingCompleted ? "/dashboard" : "/onboarding");
    }
  }, [authLoading, user, router]);

  const passwordRules = [
    { label: "8+ characters", ok: password.length >= 8 },
    { label: "Uppercase letter", ok: /[A-Z]/.test(password) },
    { label: "Lowercase letter", ok: /[a-z]/.test(password) },
    { label: "Number", ok: /[0-9]/.test(password) },
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError("");

    const parsed = registerSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: errs.name?.[0] ?? "",
        email: errs.email?.[0] ?? "",
        password: errs.password?.[0] ?? "",
      });
      return;
    }

    setSubmitting(true);
    try {
      await register(parsed.data);
      router.push("/onboarding");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError("Unable to create account right now. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#080B08] flex flex-col justify-center px-4 py-12">
      <div className="max-w-md w-full mx-auto">
        <Link href="/" className="inline-flex items-center gap-2.5 mb-8">
          <div className="w-8 h-8 rounded-lg bg-[#A5FF43] text-[#080B08] flex items-center justify-center">
            <Zap className="w-4 h-4 stroke-[2.5]" />
          </div>
          <span className="text-sm font-bold tracking-wider uppercase text-[#F5F7F2]">
            WELLORA <span className="text-[#A5FF43]">2.0</span>
          </span>
        </Link>

        <Card className="p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-[#F5F7F2] tracking-tight">
              Create Athlete Account
            </h1>
            <p className="text-sm text-[#9CA69A] mt-1">
              Set up your secure profile and customize your training baseline.
            </p>
          </div>

          {formError ? (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-[#FF5C5C]/10 border border-[#FF5C5C]/30 text-sm text-[#FF5C5C]"
            >
              {formError}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Full Name"
              type="text"
              autoComplete="name"
              placeholder="Aarav Sharma"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErrors.name}
            />

            <Input
              label="Email Address"
              type="email"
              autoComplete="email"
              placeholder="athlete@wellora.fit"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              {passwordRules.map((rule) => (
                <div
                  key={rule.label}
                  className={`flex items-center gap-1.5 text-xs ${
                    rule.ok ? "text-[#A5FF43]" : "text-[#9CA69A]"
                  }`}
                >
                  {rule.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Circle className="w-3.5 h-3.5" />
                  )}
                  <span>{rule.label}</span>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <Button type="submit" size="lg" loading={submitting} className="w-full">
                <UserPlus className="w-4 h-4" />
                Create Account & Continue
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </form>

          <div className="mt-6 pt-5 border-t border-[#273027] text-center text-sm text-[#9CA69A]">
            Already registered?{" "}
            <Link
              href="/login"
              className="text-[#A5FF43] font-semibold hover:text-[#C1FF76] transition-colors"
            >
              Sign In
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
