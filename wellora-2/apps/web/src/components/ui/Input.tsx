"use client";

import type { InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function Input({
  label,
  id,
  error,
  hint,
  className = "",
  ...props
}: InputProps) {
  const inputId = id ?? label.toLowerCase().replace(/\s+/g, "-");
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="block text-xs font-semibold uppercase tracking-wider text-[#9CA69A]"
      >
        {label}
      </label>
      <input
        id={inputId}
        className={`w-full px-3.5 py-2.5 rounded-xl bg-[#101510] border text-sm text-[#F5F7F2] placeholder-[#9CA69A]/50 focus:outline-none focus:ring-2 transition-colors ${
          error
            ? "border-[#FF5C5C] focus:ring-[#FF5C5C]/40"
            : "border-[#273027] focus:border-[#A5FF43] focus:ring-[#A5FF43]/25"
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs text-[#FF5C5C]" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[#9CA69A]">{hint}</p>
      ) : null}
    </div>
  );
}
