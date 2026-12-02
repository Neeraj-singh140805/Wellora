import Link from "next/link";
import { Card } from "@/components/ui/Card";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#080B08] flex items-center justify-center p-4">
      <Card className="max-w-md w-full p-8 text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#A5FF43]">
          404 — Route Not Found
        </p>
        <h1 className="text-2xl font-bold text-[#F5F7F2]">
          Page does not exist
        </h1>
        <p className="text-sm text-[#9CA69A]">
          Return to your Wellora 2.0 command center to continue training.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#A5FF43] text-[#080B08] text-sm font-semibold hover:bg-[#C1FF76] transition-colors"
        >
          Back to Dashboard
        </Link>
      </Card>
    </div>
  );
}
