import type { Metadata } from "next";
import { AuthProvider } from "@/context/AuthContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "WELLORA 2.0 | Your Body. Your Potential.",
  description: "Train Smarter. Eat Better. Recover Stronger. AI-First Fitness & Performance Ecosystem.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#080B08] text-[#F5F7F2]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
