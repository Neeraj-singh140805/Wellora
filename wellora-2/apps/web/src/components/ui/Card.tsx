import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <div
      className={`bg-[#151B15] border border-[#273027] rounded-2xl ${className}`}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "default",
  className = "",
}: {
  children: ReactNode;
  tone?: "default" | "accent" | "muted" | "error";
  className?: string;
}) {
  const tones = {
    default: "bg-[#101510] text-[#F5F7F2] border-[#273027]",
    accent: "bg-[#A5FF43]/12 text-[#A5FF43] border-[#A5FF43]/30",
    muted: "bg-[#101510] text-[#9CA69A] border-[#273027]",
    error: "bg-[#FF5C5C]/12 text-[#FF5C5C] border-[#FF5C5C]/30",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
