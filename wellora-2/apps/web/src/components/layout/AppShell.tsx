"use client";

import type { NotificationDTO } from "@wellora/shared";
import { motion } from "framer-motion";
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  Brain,
  Camera,
  CheckCheck,
  ChevronRight,
  Dumbbell,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  SlidersHorizontal,
  User as UserIcon,
  Utensils,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Card";
import { useAuth } from "@/context/AuthContext";
import { welloraApi } from "@/lib/api";

interface AppShellProps {
  children: React.ReactNode;
  requireOnboarding?: boolean;
}

const baseNavItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/coach", label: "AI Coach", icon: Brain },
  { href: "/workouts", label: "Workout Studio", icon: Dumbbell },
  { href: "/vision", label: "Form Analysis", icon: Camera },
  { href: "/nutrition", label: "Nutrition & Water", icon: Utensils },
  { href: "/recovery", label: "Recovery", icon: HeartPulse },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/challenges", label: "Challenges & PRs", icon: Award },
  { href: "/onboarding", label: "Training Setup", icon: SlidersHorizontal },
  { href: "/profile", label: "Profile & Targets", icon: UserIcon },
];

export function AppShell({
  children,
  requireOnboarding = false,
}: AppShellProps) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (requireOnboarding && !user.onboardingCompleted && pathname !== "/onboarding") {
      router.replace("/onboarding");
    }
  }, [loading, user, requireOnboarding, pathname, router]);

  useEffect(() => {
    if (!user) return;
    welloraApi.notifications
      .list()
      .then((res) => setNotifications(res.notifications))
      .catch(() => {});
  }, [user, pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#080B08] flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#9CA69A]">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#A5FF43] border-t-transparent" />
          <span className="text-sm font-medium tracking-wide">
            Loading Wellora Telemetry...
          </span>
        </div>
      </div>
    );
  }

  const navItems =
    user.role === "ADMIN"
      ? [...baseNavItems, { href: "/admin", label: "Admin Console", icon: ShieldAlert }]
      : baseNavItems;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  async function handleMarkAllRead() {
    await welloraApi.notifications.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  return (
    <div className="min-h-screen bg-[#080B08] text-[#F5F7F2] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#101510] border-r border-[#273027]">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#273027]">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#A5FF43] text-[#080B08] flex items-center justify-center">
              <Zap className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-wider uppercase block leading-none">
                Wellora
              </span>
              <span className="text-[10px] font-semibold tracking-widest uppercase text-[#A5FF43]">
                2.0 System
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            className="relative p-2 rounded-lg text-[#9CA69A] hover:text-[#F5F7F2] hover:bg-[#151B15] cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 ? (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#A5FF43]" />
            ) : null}
          </button>
        </div>

        {notifOpen ? (
          <div className="mx-3 mt-3 p-3 rounded-xl bg-[#151B15] border border-[#273027] space-y-2 max-h-64 overflow-y-auto">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F5F7F2]">
                Notifications ({unreadCount})
              </span>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="text-[#A5FF43] flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3 h-3" />
                  Read all
                </button>
              ) : null}
            </div>
            {notifications.length === 0 ? (
              <p className="text-[11px] text-[#9CA69A]">No notifications yet.</p>
            ) : (
              notifications.slice(0, 6).map((n) => (
                <div
                  key={n.id}
                  className={`p-2 rounded-lg border text-[11px] ${
                    n.isRead
                      ? "bg-[#101510] border-[#273027] text-[#9CA69A]"
                      : "bg-[#A5FF43]/10 border-[#A5FF43]/30 text-[#F5F7F2]"
                  }`}
                >
                  <p className="font-semibold">{n.title}</p>
                  <p className="opacity-80 mt-0.5">{n.message}</p>
                </div>
              ))
            )}
          </div>
        ) : null}

        <div className="flex-1 px-4 py-5 space-y-1 overflow-y-auto">
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-widest text-[#9CA69A]">
            Performance Ecosystem
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#A5FF43]/12 text-[#A5FF43] border border-[#A5FF43]/30"
                    : "text-[#9CA69A] hover:text-[#F5F7F2] hover:bg-[#151B15] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {active ? <ChevronRight className="w-4 h-4" /> : null}
              </Link>
            );
          })}

          <div className="pt-4">
            <div className="rounded-xl bg-[#151B15] border border-[#273027] p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F7F2] mb-1">
                <Activity className="w-3.5 h-3.5 text-[#A5FF43]" />
                Full Ecosystem Live
              </div>
              <p className="text-[11px] text-[#9CA69A] leading-relaxed">
                Workouts, AI Coach, Vision, Analytics & Gamification synced to PostgreSQL.
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-[#273027] space-y-2.5">
          <div className="px-2">
            <p className="text-sm font-semibold text-[#F5F7F2] truncate">
              {user.name}
            </p>
            <p className="text-xs text-[#9CA69A] truncate">{user.email}</p>
            <div className="mt-2 flex items-center gap-2">
              <Badge tone={user.onboardingCompleted ? "accent" : "muted"}>
                {user.onboardingCompleted ? "Profile Active" : "Setup Pending"}
              </Badge>
              {user.role === "ADMIN" ? <Badge tone="accent">ADMIN</Badge> : null}
            </div>
          </div>
          <button
            onClick={() => void logout()}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-[#9CA69A] hover:text-[#FF5C5C] hover:bg-[#FF5C5C]/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Topbar */}
      <header className="lg:hidden sticky top-0 z-40 h-14 bg-[#101510]/95 backdrop-blur border-b border-[#273027] px-4 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#A5FF43] text-[#080B08] flex items-center justify-center">
            <Zap className="w-4 h-4 stroke-[2.5]" />
          </div>
          <span className="text-sm font-bold tracking-wider uppercase">
            Wellora 2.0
          </span>
        </Link>
        <button
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation"
          className="p-2 rounded-lg text-[#9CA69A] hover:text-[#F5F7F2] hover:bg-[#151B15]"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="lg:hidden bg-[#101510] border-b border-[#273027] px-4 py-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                  active
                    ? "bg-[#A5FF43]/12 text-[#A5FF43] border border-[#A5FF43]/30"
                    : "text-[#9CA69A] hover:text-[#F5F7F2]"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
          <button
            onClick={() => void logout()}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#FF5C5C] hover:bg-[#FF5C5C]/10"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64">
        <motion.main
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}
