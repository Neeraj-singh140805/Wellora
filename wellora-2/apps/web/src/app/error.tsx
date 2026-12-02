"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#080B08] flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-8 text-center space-y-4 border-[#FF5C5C]/40">
        <AlertTriangle className="w-10 h-10 text-[#FF5C5C] mx-auto" />
        <h1 className="text-xl font-bold text-[#F5F7F2]">
          Something went wrong
        </h1>
        <p className="text-sm text-[#9CA69A]">
          {error.message || "An unexpected client rendering error occurred."}
        </p>
        <Button onClick={reset} className="w-full">
          <RotateCcw className="w-4 h-4" />
          Try Again
        </Button>
      </Card>
    </div>
  );
}
